import "server-only";
import { z } from "zod";

/**
 * The only file that talks to an AI provider.
 * Main: Gemini (Interactions API). When the main model is busy or at its limit, a lighter
 * Gemini model with its own quota is tried. Backup: Groq (chat completions).
 * Docs: https://ai.google.dev/gemini-api/docs/interactions
 *       https://console.groq.com/docs/structured-outputs
 */

type ProviderName = "gemini" | "groq";
type Target = { provider: ProviderName; model: string; label: string; light: boolean };

export type LlmHooks = {
  /** Runs before every request. Throw to stop. */
  beforeCall: () => Promise<void>;
  /** Runs after every request. `refund` is true when the provider refused it without doing work. */
  afterCall: (r: { refund: boolean; tokens: number }) => Promise<void>;
  onWait: (seconds: number, provider: string, why: "limit" | "busy") => Promise<void>;
};

export type LlmRequest<T> = {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** Returns a reason when the reply is well-formed but unusable. */
  check?: (value: T) => string | null;
  /** Most tokens the answer should need. */
  maxOutput: number;
  hooks: LlmHooks;
};

/** `switched` says why the main model was not used, or is null when it was. */
export type LlmResult<T> = { value: T; provider: ProviderName; model: string; tokens: number; switched: string | null };

export class LlmUnavailable extends Error {
  constructor(
    public kind: "quota" | "config" | "error",
    message: string,
  ) {
    super(message);
  }
}

class RateLimited extends Error {
  constructor(
    public waitSeconds: number,
    public daily: boolean,
  ) {
    super("rate limited");
  }
}
/** The provider is overloaded or down for the moment. It did no work. */
class Busy extends Error {
  constructor(public waitSeconds: number) {
    super("busy");
  }
}
class BadKey extends Error {}
class Refused extends Error {} // the provider did no work
class BadReply extends Error {
  constructor(
    message: string,
    public tokens = 0,
    /** Set when the reply was well-formed but broke a rule, so asking again with the reason can help. */
    public fixable = false,
  ) {
    super(message);
  }
}

const LABEL: Record<ProviderName, string> = { gemini: "Gemini", groq: "Groq" };
/** With three models and one retry each, a step stays inside the route's 300 seconds. */
const TIMEOUT_MS = 45_000;
const GROQ_MAX_TOTAL = 6000;
/** The main provider has a backup, so it is not worth waiting long for. */
const MAX_WAIT_WITH_BACKUP = 20;
const MAX_WAIT_LAST = 60;
const BUSY_WAIT = 2;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Deliberately on the high side, so the Groq limit is never crossed. */
export function estimateTokens(text: string) {
  let ascii = 0;
  let other = 0;
  for (const ch of text) if (ch.charCodeAt(0) < 128) ascii++;
  else other++;
  return Math.ceil(ascii / 3.3 + other * 1.2);
}

function config() {
  const main: ProviderName = process.env.LLM_PROVIDER === "groq" ? "groq" : "gemini";
  const order: ProviderName[] = main === "groq" ? ["groq", "gemini"] : ["gemini", "groq"];
  const keys = { gemini: process.env.GEMINI_API_KEY, groq: process.env.GROQ_API_KEY };
  const geminiMain = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const light = process.env.GEMINI_LITE_MODEL || "gemini-3.5-flash-lite";
  const models: Record<ProviderName, Target[]> = {
    gemini: [
      { provider: "gemini", model: geminiMain, label: "Gemini", light: false },
      ...(light === geminiMain ? [] : [{ provider: "gemini" as const, model: light, label: "Gemini Lite", light: true }]),
    ],
    groq: [{ provider: "groq", model: process.env.GROQ_MODEL || "openai/gpt-oss-120b", label: "Groq", light: false }],
  };
  // One model for the whole app, with no fallback. Used for the benchmark, where mixing models would be unfair.
  const fixed = process.env.LLM_FIXED_MODEL;
  if (fixed) {
    const provider: ProviderName = fixed.startsWith("gemini") ? "gemini" : "groq";
    return { order: keys[provider] ? [provider] : [], keys, targets: [{ provider, model: fixed, label: fixed, light: false }], fixed };
  }
  const withKey = order.filter((p) => keys[p]);
  return { order: withKey, keys, targets: withKey.flatMap((p) => models[p]), fixed: null };
}

/** Keeps the provider's own words for the server log, and nothing secret. */
function logFailure(url: string, model: unknown, status: number, text: string) {
  let message = text;
  try {
    message = JSON.parse(text).error?.message ?? text;
  } catch {}
  for (const key of [process.env.GEMINI_API_KEY, process.env.GROQ_API_KEY]) if (key) message = String(message).split(key).join("***");
  console.warn(`[ai] ${new URL(url).host} ${model} returned ${status}: ${String(message).slice(0, 300)}`);
}

async function post(url: string, headers: Record<string, string>, body: { model: string } & Record<string, unknown>) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.warn(`[ai] ${new URL(url).host} ${body.model} did not answer in time`);
    // It may have done work before the connection dropped, so this is not refunded.
    throw new BadReply("did not answer in time");
  }
  const text = await res.text().catch(() => "");
  if (res.ok) {
    try {
      return JSON.parse(text);
    } catch {
      throw new BadReply("sent a reply that could not be read");
    }
  }
  logFailure(url, body.model, res.status, text);
  if (res.status === 429) {
    const header = Number(res.headers.get("retry-after"));
    const hint = text.match(/(?:retry(?:Delay"?\s*:\s*"| in )|try again in )(?:(\d+)m)?([\d.]+)s/i);
    const wait = header || (hint ? Number(hint[1] ?? 0) * 60 + Number(hint[2]) : 10);
    throw new RateLimited(Math.ceil(wait), /per ?day|\((?:RPD|TPD)\)/i.test(text));
  }
  if ([500, 502, 503, 504].includes(res.status)) throw new Busy(Number(res.headers.get("retry-after")) || 10);
  if (res.status === 401 || res.status === 403 || /api[ _]key[^.]*(invalid|not valid)|invalid[^.]*api[ _]key/i.test(text))
    throw new BadKey();
  if (/json_validate_failed/.test(text)) throw new BadReply("sent a reply in the wrong format");
  throw new Refused(`returned error ${res.status}`);
}

type Raw = { text: string; tokens: number };

async function callGemini(key: string, model: string, r: LlmRequest<unknown>, schema: unknown): Promise<Raw> {
  const data = await post(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    { "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
    {
      model,
      store: false,
      system_instruction: r.system,
      input: r.prompt,
      // Thinking counts as output. "low" is the least this model allows, so leave headroom.
      generation_config: { thinking_level: "low", max_output_tokens: r.maxOutput + 4000 },
      response_format: { type: "text", mime_type: "application/json", schema },
    },
  );
  const tokens = data.usage?.total_tokens ?? 0;
  type Step = { type: string; content?: { type: string; text?: string }[] };
  const text = ((data.steps ?? []) as Step[])
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .map((c) => (c.type === "text" ? (c.text ?? "") : ""))
    .join("");
  if (data.status && data.status !== "completed") throw new BadReply("stopped before it finished", tokens);
  return { text, tokens };
}

async function callGroq(key: string, model: string, r: LlmRequest<unknown>, schema: unknown): Promise<Raw> {
  const input = estimateTokens(r.system + r.prompt + JSON.stringify(schema)) + 100;
  const room = GROQ_MAX_TOTAL - 100 - input;
  if (room < Math.min(r.maxOutput, 1000)) throw new Refused("cannot take a request this long");
  const data = await post(
    "https://api.groq.com/openai/v1/chat/completions",
    { Authorization: `Bearer ${key}` },
    {
      model,
      messages: [
        { role: "system", content: r.system },
        { role: "user", content: r.prompt },
      ],
      reasoning_effort: "low",
      max_completion_tokens: Math.min(room, r.maxOutput + 1000),
      response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema } },
    },
  );
  const tokens = data.usage?.total_tokens ?? 0;
  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length") throw new BadReply("stopped before it finished", tokens);
  return { text: choice?.message?.content ?? "", tokens };
}

function parse<T>(r: LlmRequest<T>, raw: Raw): T {
  let json: unknown;
  try {
    json = JSON.parse(raw.text);
  } catch {
    throw new BadReply("sent a reply that could not be read", raw.tokens);
  }
  const out = r.schema.safeParse(json);
  if (!out.success) throw new BadReply("sent a reply in the wrong format", raw.tokens);
  const problem = r.check?.(out.data);
  if (problem) throw new BadReply(problem, raw.tokens, true);
  return out.data;
}

type Failure = { kind: "quota" | "config" | "error"; text: string; short: string };

export async function generate<T>(r: LlmRequest<T>): Promise<LlmResult<T>> {
  const { order, keys, targets, fixed } = config();
  if (!order.length)
    throw new LlmUnavailable("config", "No AI key is set. Add GEMINI_API_KEY or GROQ_API_KEY to .env.local, restart the app, then resume.");

  const schema = z.toJSONSchema(r.schema) as Record<string, unknown>;
  delete schema.$schema;

  const failures: Failure[] = [];
  /** A lighter model of the same provider only helps when the main one is busy or at its limit. */
  let tryLight = false;
  let prompt = r.prompt;

  for (const [i, { provider, model, label, light }] of targets.entries()) {
    if (light && !tryLight) continue;
    const last = i === targets.length - 1;
    const call = provider === "gemini" ? callGemini : callGroq;
    tryLight = false;

    for (let attempt = 0; ; attempt++) {
      await r.hooks.beforeCall();
      try {
        const raw = await call(keys[provider]!, model, { ...r, prompt } as LlmRequest<unknown>, schema);
        const value = parse(r, raw);
        await r.hooks.afterCall({ refund: false, tokens: raw.tokens });
        return { value, provider, model, tokens: raw.tokens, switched: failures.map((f) => f.short).join(", ") || null };
      } catch (e) {
        if (e instanceof RateLimited || e instanceof Busy) {
          await r.hooks.afterCall({ refund: true, tokens: 0 });
          const limited = e instanceof RateLimited;
          const daily = limited && e.daily;
          const wait = limited || last ? e.waitSeconds : BUSY_WAIT;
          if (attempt === 0 && !daily && wait <= (last ? MAX_WAIT_LAST : MAX_WAIT_WITH_BACKUP)) {
            await r.hooks.onWait(wait, label, limited ? "limit" : "busy");
            await sleep(wait * 1000);
            continue;
          }
          tryLight = true;
          failures.push(
            limited
              ? { kind: "quota", text: `${label} has reached its ${daily ? "daily" : "rate"} limit`, short: `${label} ${daily ? "daily " : ""}limit reached` }
              : { kind: "error", text: `${label} is too busy to answer`, short: `${label} busy` },
          );
        } else if (e instanceof BadKey) {
          await r.hooks.afterCall({ refund: true, tokens: 0 });
          failures.push({ kind: "config", text: `${label} did not accept its API key`, short: `${label} key not accepted` });
        } else if (e instanceof Refused || e instanceof BadReply) {
          await r.hooks.afterCall(e instanceof Refused ? { refund: true, tokens: 0 } : { refund: false, tokens: e.tokens });
          if (e instanceof BadReply && e.fixable) {
            console.warn(`[ai] ${model} ${e.message}`);
            prompt = `${r.prompt}\n\nAn earlier reply was not accepted because it ${e.message}. Correct that.`;
            if (attempt === 0) continue;
          }
          failures.push({ kind: "error", text: `${label} ${e.message}`, short: `${label} ${e.message}` });
        } else throw e;
        break;
      }
    }
  }

  const kinds = new Set(failures.map((f) => f.kind));
  const kind = kinds.size === 1 ? failures[0].kind : kinds.has("quota") && !kinds.has("error") ? "quota" : "error";
  const missing = fixed ? " LLM_FIXED_MODEL is set, so no other AI was tried." : order.length === 1 ? ` No ${LABEL[order[0] === "gemini" ? "groq" : "gemini"]} backup key is set.` : "";
  const next =
    kind === "quota"
      ? "Your work is saved. Resume later, when the limit has reset."
      : kind === "config"
        ? "Check the keys in .env.local, restart the app, then resume."
        : "Your work is saved. Wait a few minutes, then resume to try this step again.";
  throw new LlmUnavailable(kind, `${failures.map((f) => f.text).join(". ")}.${missing} ${next}`);
}
