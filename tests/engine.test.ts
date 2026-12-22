import { beforeEach, describe, expect, it } from "vitest";
import { advance } from "@/lib/engine/advance";
import { settleTeam } from "@/lib/engine/plan";
import type { Store } from "@/lib/engine/store";
import type { Agent, Body, Issue, Item, Run, Skill, Step } from "@/lib/engine/types";
import { estimateTokens, LlmUnavailable } from "@/lib/llm";
import { agents as seedAgents } from "@/seed/agents";
import { industries } from "@/seed/industries";
import { skills as seedSkills } from "@/seed/skills";

const agents = seedAgents as unknown as Agent[];
const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "Wake up by the river", caption: "Three rooms.", hashtags: ["#coorg"], image_idea: "The porch", scenes: [], ...over });

function memory(run: Partial<Run> = {}) {
  const r: Run = {
    id: "r", workspace_id: "w", goal: "Plan Diwali week for my homestay", post_from: "2027-10-20", post_until: "2027-10-30",
    brand_snapshot: { name: "River House", industry_slug: "hospitality", location: "Coorg", facts: "Three rooms. ₹3,500 a night with breakfast.", contact: "WhatsApp", voice: "Warm" },
    status: "running", pause_reason: null, pause_message: null, epoch: 0, direction: null, calls_used: 0, call_limit: 12, tokens_used: 0, token_limit: 60000, created_at: "", ...run,
  };
  const s = { run: r, steps: [] as Step[], items: [] as (Item & { epoch: number; version: number; issues?: Issue[] })[], said: [] as string[], comments: [] as string[], answers: [] as string[], locked: false, failSave: false };
  const store: Store = {
    claim: async () => (s.locked || r.status !== "running" ? null : ((s.locked = true), structuredClone(r))),
    release: async () => void (s.locked = false),
    run: async () => structuredClone(r),
    steps: async () => structuredClone(s.steps),
    agents: async () => agents,
    skillsFor: async (slug) => seedAgents.find((a) => a.slug === slug)!.skills.map((k) => seedSkills.find((x) => x.slug === k) as unknown as Skill),
    industry: async () => industries[0],
    comments: async () => s.comments,
    answers: async () => s.answers,
    items: async (_, epoch) => s.items.filter((i) => i.epoch === epoch).sort((a, b) => a.item_key.localeCompare(b.item_key)),
    startStep: async (run, p) => {
      let st = s.steps.find((x) => x.epoch === run.epoch && x.step_key === p.key);
      if (!st) s.steps.push((st = { id: `${run.epoch}/${p.key}`, epoch: run.epoch, step_key: p.key, stage: p.stage, round: p.round, agent_slug: p.agentSlug, status: "working", status_note: null, output: null, provider: null, model: null, skills_used: [], tokens: 0, started_at: "" }));
      st.status = "working";
      return structuredClone(st);
    },
    updateStep: async (id, patch) => void Object.assign(s.steps.find((x) => x.id === id)!, patch),
    reserveCall: async () => r.calls_used < r.call_limit && Boolean(++r.calls_used),
    settleCall: async (_, refund, tokens) => { if (refund) r.calls_used--; r.tokens_used += tokens; },
    saveDrafts: async (_, epoch, version, drafts) => {
      if (s.failSave) throw new Error("connection lost");
      for (const d of drafts) {
        s.items = s.items.filter((i) => !(i.epoch === epoch && i.item_key === d.plan.key));
        s.items.push({ id: d.plan.key, item_key: d.plan.key, format: d.plan.format, purpose: d.plan.purpose, body: d.body, epoch, version });
      }
    },
    saveChecks: async (_, epoch, checks) => { for (const c of checks) s.items.find((i) => i.epoch === epoch && i.item_key === c.key)!.issues = c.issues; },
    say: async (_, __, text) => void s.said.push(text),
    pause: async (_, reason, message) => { if (r.status === "running") Object.assign(r, { status: "paused", pause_reason: reason, pause_message: message }); },
    complete: async () => void (r.status = "completed"),
  };
  return { s, r, store };
}

const seen: { stage: string; system: string; prompt: string }[] = [];
type Opts = { revise?: number; fix?: string; draft?: Partial<Body>; switched?: string | null; missing?: string[]; onStage?: (stage: string) => void };
/** Stands in for the AI in tests only. It replies in the right format for each step. */
function fakeAi({ revise = 0, fix = "Be specific", draft = {}, switched = null, missing = [], onStage }: Opts = {}) {
  let critiques = 0;
  return (async (q: { system: string; prompt: string; hooks: { beforeCall(): Promise<void>; afterCall(r: object): Promise<void> }; schema: { parse(v: unknown): unknown }; check?: (v: never) => string | null }) => {
    await q.hooks.beforeCall();
    const name = q.system.match(/You are the ([\w ]+)[.\s]/)![1];
    const stage = name.startsWith("coordinator") ? "coordinate" : agents.find((a) => name.startsWith(a.name))!.stage;
    seen.push({ stage, system: q.system, prompt: q.prompt });
    onStage?.(stage);
    const keys = [...new Set([...q.prompt.matchAll(/^\[(item-\d)\]/gm)].map((m) => m[1]))];
    const reply = {
      coordinate: () => ({ picks: agents.map((a) => ({ agent: a.slug, reason: "Useful." })) }),
      research: () => ({ summary: "Families.", audience: ["Families"], doubts: [], timing: [], strong_facts: ["Three rooms"], missing, booking: { wants_bookings: false, stay_from: "" } }),
      strategy: () => ({ summary: "Plan.", brief: "b", theme: "t", items: [{ format: "post", purpose: "Teach", angle: "a", date: "2027-10-21", asks_to_book: false }, { format: "reel_script", purpose: "Show", angle: "b", date: "2030-01-01", asks_to_book: false }] }),
      draft: () => ({ summary: "Drafts.", items: keys.map((key) => ({ key, ...body(draft), ...(key === "item-2" && { caption: draft.caption && draft.caption.length > 150 ? draft.caption : "word ".repeat(30) }), scenes: Array(4).fill({ seconds: 5, shot: "s", voice: "v", on_screen: "o" }) })) }),
      critique: () => ({ summary: "Review.", reviews: keys.map((key, i) => ({ key, verdict: i === 0 && critiques < revise ? "revise" : "pass", weakest_line: "", fix, question: "" })) }),
      compliance: () => ({ summary: "Checked.", checks: keys.map((key) => ({ key, verdict: "pass", issues: [] })) }),
    }[stage as "draft"]!();
    if (stage === "critique") critiques++;
    const value = q.schema.parse(reply);
    expect(q.check?.(value as never) ?? null).toBeNull();
    await q.hooks.afterCall({ refund: false, tokens: 1000 });
    return { value, provider: "gemini", model: "m", tokens: 1000, switched };
  }) as never;
}
async function runAll(store: Store, ai: never, max = 20) {
  for (let i = 0; i < max; i++) {
    const r = await advance("r", store, ai);
    if (r !== "stepped") return r;
  }
  throw new Error("never finished");
}
const stages = () => seen.map((x) => x.stage);
beforeEach(() => void (seen.length = 0));

describe("a full run", () => {
  it("goes research, strategy, drafts, critique, compliance, then completes", async () => {
    const { s, r, store } = memory();
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(stages()).toEqual(["coordinate", "research", "strategy", "draft", "critique", "compliance"]);
    expect(r).toMatchObject({ status: "completed", calls_used: 6, tokens_used: 6000 });
    expect(s.items.map((i) => i.issues)).toEqual([[], []]);
    expect(s.items[0].body.scenes).toEqual([]);
    expect(s.steps.every((x) => x.status === "done")).toBe(true);
  });

  it("keeps the reason for a switch of AI on the finished step", async () => {
    const { s, store } = memory();
    await advance("r", store, fakeAi({ switched: "Gemini limit reached" }));
    await advance("r", store, fakeAi());
    expect(s.steps.map((x) => [x.status, x.status_note])).toEqual([["done", "Gemini limit reached"], ["done", null]]);
  });

  it("drops a planned date outside the posting window", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi());
    const plan = s.steps.find((x) => x.stage === "strategy")!.output as { items: { date: string | null }[] };
    expect(plan.items.map((i) => i.date)).toEqual(["2027-10-21", null]);
  });

  it("stops at two revision rounds even if the critic is never happy", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ revise: 99 }));
    expect(stages()).toEqual(["coordinate", "research", "strategy", "draft", "critique", "draft", "critique", "draft", "compliance"]);
    expect(s.items.find((i) => i.item_key === "item-1")!.version).toBe(3);
    expect(s.items.find((i) => i.item_key === "item-2")!.version).toBe(1);
  });

  it("keeps prompts short enough for the backup provider", async () => {
    const { store } = memory();
    await runAll(store, fakeAi({ revise: 99, draft: { caption: "word ".repeat(120) } }));
    for (const x of seen) expect(estimateTokens(x.system + x.prompt), x.stage).toBeLessThan(2600);
  });

  it("turns missing facts into questions for the owner", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ missing: ["What time is check-in?"] }));
    expect(s.said[1]).toMatch(/Questions for you[\s\S]*- What time is check-in\?/);
  });

  it("waits for the owner's answers before the plan starts, then uses them", async () => {
    const { s, r, store } = memory();
    const ai = fakeAi({ missing: ["What time is check-in?"] });
    expect(await runAll(store, ai)).toBe("stopped");
    expect(stages()).toEqual(["coordinate", "research"]);
    expect(r).toMatchObject({ status: "paused", pause_reason: "owner", pause_message: expect.stringMatching(/a question for you/) });
    s.answers.push("What time is check-in?\n2 pm");
    r.status = "running";
    expect(await runAll(store, ai)).toBe("completed");
    expect(seen.find((x) => x.stage === "strategy")!.prompt).toContain("What time is check-in? 2 pm");
  });

  it("does not send a draft back when the critic asks for a missing price", async () => {
    const { s, store } = memory();
    const facts = { ...(await store.run("r")).brand_snapshot, facts: "Three rooms." };
    store.claim = ((claim) => async (...a: Parameters<typeof claim>) => { const c = await claim(...a); return c && { ...c, brand_snapshot: facts }; })(store.claim);
    await runAll(store, fakeAi({ revise: 99, fix: "Mention pricing transparency." }));
    expect(stages()).toEqual(["coordinate", "research", "strategy", "draft", "critique", "compliance"]);
    expect(s.said.join()).toContain("What are your prices, and what do they include?");
  });

  it("loads only the skills for the planned formats", async () => {
    const { store } = memory();
    await runAll(store, fakeAi());
    expect(seen.find((x) => x.stage === "research")!.system).not.toContain("Instagram caption");
  });
});

describe("limits and recovery", () => {
  it("skips revisions to save the last call for compliance", async () => {
    const { r, store } = memory({ call_limit: 6 });
    expect(await runAll(store, fakeAi({ revise: 99 }))).toBe("completed");
    expect(stages().at(-1)).toBe("compliance");
    expect(r.calls_used).toBe(6);
  });

  it("never goes over the call limit", async () => {
    const { r, store } = memory({ call_limit: 3 });
    expect(await runAll(store, fakeAi())).toBe("stopped");
    expect(r).toMatchObject({ calls_used: 3, status: "paused", pause_reason: "call_limit" });
  });

  it("stops before crossing the token limit", async () => {
    const { r, store } = memory({ token_limit: 8500 });
    await runAll(store, fakeAi());
    expect(r).toMatchObject({ status: "paused", pause_reason: "token_limit" });
    expect(r.tokens_used).toBeLessThanOrEqual(8500);
  });

  it("pauses with the message when both providers are out, then resumes where it stopped", async () => {
    const { s, r, store } = memory();
    let out = true;
    const ai = fakeAi({ onStage: (st) => { if (st === "draft" && out) throw new LlmUnavailable("quota", "Both are out."); } });
    expect(await runAll(store, ai)).toBe("stopped");
    expect(r).toMatchObject({ status: "paused", pause_reason: "quota", pause_message: "Both are out." });
    expect(s.items).toEqual([]);
    out = false;
    r.status = "running";
    expect(await runAll(store, ai)).toBe("completed");
    expect(stages().filter((x) => x === "research")).toHaveLength(1);
  });

  it("reuses a saved reply instead of generating it again", async () => {
    const { s, r, store } = memory();
    s.failSave = true;
    expect(await runAll(store, fakeAi())).toBe("stopped");
    expect(r.pause_reason).toBe("error");
    s.failSave = false;
    r.status = "running";
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(stages().filter((x) => x === "draft")).toHaveLength(1);
  });

  it("does not let two requests work on one run", async () => {
    const { s, store } = memory();
    s.locked = true;
    expect(await advance("r", store, fakeAi())).toBe("busy");
    expect(seen).toEqual([]);
  });
});

describe("the owner", () => {
  it("can redirect: research is kept, the plan and drafts are redone", async () => {
    const { s, r, store } = memory();
    for (let i = 0; i < 4; i++) await advance("r", store, fakeAi());
    Object.assign(r, { epoch: 1, direction: "Focus on couples" });
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(stages()).toEqual(["coordinate", "research", "strategy", "draft", "strategy", "draft", "critique", "compliance"]);
    expect(seen[4].prompt).toContain("Focus on couples");
    expect(s.items.filter((i) => i.epoch === 1)).toHaveLength(2);
  });

  it("keeps a pause made while a step is working, and saves that step", async () => {
    const { s, r, store } = memory();
    await advance("r", store, fakeAi({ onStage: () => void Object.assign(r, { status: "paused", pause_reason: "owner" }) }));
    expect(r).toMatchObject({ status: "paused", pause_reason: "owner" });
    expect(s.steps[0].status).toBe("done");
    expect(await advance("r", store, fakeAi())).toBe("stopped");
  });

  it("comments reach the next step", async () => {
    const { s, store } = memory();
    s.comments.push("Mention the bonfire");
    for (let i = 0; i < 2; i++) await advance("r", store, fakeAi());
    expect(seen[1].prompt).toContain("Mention the bonfire");
  });
});

describe("compliance", () => {
  it("flags invented prices and blocked wording even when the AI passes them", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ draft: { caption: "Stay for ₹2,999. 20% off, guaranteed. Usually ₹3,500." } }));
    expect(s.items[0].issues!.map((i) => i.quote)).toEqual(["₹2,999", "20%", "guaranteed"]);
  });
  it("accepts a price the owner gave in a comment", async () => {
    const { s, store } = memory();
    s.comments.push("The bonfire costs ₹800");
    await runAll(store, fakeAi({ draft: { caption: "Bonfire for ₹800." } }));
    expect(s.items[0].issues).toEqual([]);
  });
  it("always joins the team, even if the coordinator leaves it out", () => {
    const team = settleTeam([{ agent: "content-writer", reason: "x" }, { agent: "made-up", reason: "x" }], agents);
    expect(team.map((t) => [t.agent, t.added_by])).toEqual([
      ["guest-season-researcher", "rule"], ["campaign-strategist", "rule"], ["content-writer", "coordinator"], ["critic", "rule"], ["compliance-checker", "rule"],
    ]);
  });
});
