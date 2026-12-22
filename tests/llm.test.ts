import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { estimateTokens, generate, LlmUnavailable } from "@/lib/llm";

const schema = z.object({ word: z.string() });
const calls: { url: string; body: Record<string, any>; headers: Record<string, string> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
let replies: (() => Response)[] = [];
const count = { reserved: 0, refunded: 0, tokens: 0, waits: [] as string[] };
const hooks = {
  beforeCall: async () => void count.reserved++,
  afterCall: async (r: { refund: boolean; tokens: number }) => {
    if (r.refund) count.refunded++;
    count.tokens += r.tokens;
  },
  onWait: async (s: number, p: string) => void count.waits.push(`${p} ${s}`),
};
const ask = (prompt = "Say a word") => generate({ system: "sys", prompt, schema, maxOutput: 1000, hooks });

const gemini = (text: string) => () =>
  Response.json({ status: "completed", usage: { total_tokens: 100 }, steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text }] }] });
const groq = (content: string) => () => Response.json({ usage: { total_tokens: 80 }, choices: [{ finish_reason: "stop", message: { content } }] });
const limit = (after: string, text = "rate limit") => () => new Response(text, { status: 429, headers: { "retry-after": after } });

const busy = () => Response.json({ error: { message: "high demand", code: "service_unavailable" } }, { status: 503, headers: { "retry-after": "30" } });

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  calls.length = 0;
  replies = [];
  Object.assign(count, { reserved: 0, refunded: 0, tokens: 0, waits: [] });
  vi.stubEnv("LLM_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "g-key");
  vi.stubEnv("GROQ_API_KEY", "q-key");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(init.body as string), headers: init.headers as Record<string, string> });
    const next = replies.shift();
    if (!next) throw new Error("unexpected request");
    return next();
  });
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void) => (fn(), 0)) as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("generate", () => {
  it("uses Gemini first, without storing the conversation", async () => {
    replies = [gemini('{"word":"hi"}')];
    expect(await ask()).toMatchObject({ value: { word: "hi" }, provider: "gemini", model: "gemini-3.8-flash", tokens: 100 });
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ store: false, generation_config: { thinking_level: "low" } });
    expect(count).toMatchObject({ reserved: 1, refunded: 0, tokens: 100 });
  });

  it("waits and retries once on a 429, then tries the lighter Gemini model, then Groq", async () => {
    replies = [limit("7"), limit("7"), limit("99"), groq('{"word":"yo"}')];
    expect(await ask()).toMatchObject({ provider: "groq", model: "openai/gpt-oss-120b", switched: "Gemini limit reached, Gemini Lite limit reached" });
    expect(count.waits).toEqual(["Gemini 7"]);
    expect(calls.map((c) => c.body.model)).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "openai/gpt-oss-120b"]);
    expect(count.reserved - count.refunded).toBe(1);
  });

  it("retries an overloaded Gemini once, then stays on Gemini with the lighter model", async () => {
    replies = [busy, busy, gemini('{"word":"hi"}')];
    expect(await ask()).toMatchObject({ provider: "gemini", model: "gemini-3.5-flash-lite", switched: "Gemini busy" });
    expect(calls.map((c) => c.body.model)).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"]);
    expect(count.reserved - count.refunded).toBe(1);
  });

  it("uses only the fixed model, and never another one, when it is set for the benchmark", async () => {
    vi.stubEnv("LLM_FIXED_MODEL", "gemini-3.5-flash-lite");
    replies = [busy, busy];
    const err = await ask().catch((e) => e);
    expect(err.message).toMatch(/no other AI was tried/);
    expect(new Set(calls.map((c) => c.body.model))).toEqual(new Set(["gemini-3.5-flash-lite"]));
  });

  it("asks the same model once more, with the reason, when a reply breaks a rule", async () => {
    replies = [gemini('{"word":"no"}'), gemini('{"word":"yes"}')];
    const res = await generate({ system: "s", prompt: "p", schema, maxOutput: 100, hooks, check: (v) => (v.word === "no" ? "said no" : null) });
    expect(res).toMatchObject({ value: { word: "yes" }, switched: null });
    expect(calls[1].body.input).toContain("because it said no");
  });

  it("does not report a switch when a retry of the main model works", async () => {
    replies = [busy, gemini('{"word":"hi"}')];
    expect(await ask()).toMatchObject({ model: "gemini-3.8-flash", switched: null });
  });

  it("does not try the lighter model with a key Gemini has rejected", async () => {
    replies = [() => new Response("bad", { status: 401 }), groq('{"word":"yo"}')];
    expect(await ask()).toMatchObject({ provider: "groq", switched: "Gemini key not accepted" });
    expect(calls).toHaveLength(2);
  });

  it("logs the provider's own error, without the key", async () => {
    replies = [() => Response.json({ error: { message: "Bad thing with g-key" } }, { status: 400 }), groq('{"word":"yo"}')];
    await ask();
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(logged).toContain("gemini-3.8-flash");
    expect(logged).toContain("400");
    expect(logged).toContain("Bad thing with ***");
    expect(logged).not.toContain("g-key");
  });

  it("does not wait for a daily limit", async () => {
    replies = [limit("5", "Quota exceeded: GenerateRequestsPerDayPerProject"), limit("5", "per day"), groq('{"word":"yo"}')];
    expect((await ask()).switched).toBe("Gemini daily limit reached, Gemini Lite daily limit reached");
    expect(count.waits).toEqual([]);
  });

  it.each([
    ["a refused request", () => new Response("oops", { status: 400 })],
    ["an unreadable reply", gemini("not json")],
    ["the wrong format", gemini('{"other":1}')],
  ])("switches to Groq after %s", async (_, first) => {
    replies = [first, groq('{"word":"yo"}')];
    expect((await ask()).provider).toBe("groq");
  });

  it("reports quota when both are out, and returns nothing", async () => {
    replies = [limit("999"), limit("999"), limit("999")];
    const err = await ask().catch((e) => e);
    expect(err).toBeInstanceOf(LlmUnavailable);
    expect(err.kind).toBe("quota");
    expect(err.message).toMatch(/Gemini has reached its rate limit\. Gemini Lite has reached its rate limit\. Groq has reached its rate limit/);
    expect(count.reserved - count.refunded).toBe(0);
  });

  it("explains missing and rejected keys", async () => {
    replies = [() => new Response("bad", { status: 401 }), () => new Response("bad", { status: 401 })];
    expect(await ask().catch((e) => e)).toMatchObject({ kind: "config" });
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    expect(await ask().catch((e) => e)).toMatchObject({ kind: "config", message: expect.stringMatching(/No AI key is set/) });
  });

  it("keeps every Groq request under 6,000 tokens and refuses longer ones", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const prompt = "word ".repeat(2500);
    replies = [groq('{"word":"yo"}')];
    await ask(prompt);
    const b = calls[0].body;
    expect(estimateTokens(prompt + JSON.stringify(b.response_format)) + b.max_completion_tokens).toBeLessThan(6000);
    expect(b.response_format.json_schema.strict).toBe(true);
    await expect(ask("word ".repeat(5000))).rejects.toThrow(/cannot take a request this long/);
    expect(calls).toHaveLength(1);
  });
});
