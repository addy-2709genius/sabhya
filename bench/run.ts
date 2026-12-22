/**
 * Runs the team that is in this checkout on the fixed goals, with one fixed model, and saves what happened.
 *   npm run bench -- <label> [goal id, "practice" or "others"]
 * It uses the app's own engine with an in-memory store, so it never touches the database.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { oneModel } from "../lib/benchmark";
import { advance } from "../lib/engine/advance";
import { formatAnswers, questionsFor, researchFrom } from "../lib/engine/owner";
import { LIMITS } from "../lib/engine/plan";
import type { Store } from "../lib/engine/store";
import type { Body, Issue, Item, Run, Step } from "../lib/engine/types";
import { estimateTokens, generate } from "../lib/llm";
import { industries } from "../seed/industries";
import { BRAND, BRIEFS, MODEL, OTHERS, PRACTICE, TODAY } from "./briefs";
import { score } from "./score";

process.env.LLM_FIXED_MODEL = MODEL;
const [label, only] = process.argv.slice(2);
if (!label) throw new Error("Give this version a label, for example: npm run bench -- 44");

type Draft = Item & { version: number; issues: Issue[]; time?: string };

type Brief = (typeof BRIEFS)[number] & Partial<Pick<(typeof OTHERS)[number], "brand" | "facts">>;

async function runBrief(b: Brief) {
  const brand = b.brand ?? BRAND;
  const run: Run = {
    id: b.id, workspace_id: "bench", goal: b.goal, post_from: b.post_from, post_until: b.post_until, brand_snapshot: brand,
    mode: "quick", channels: ["instagram"], formats: ["post", "carousel", "reel_script"], language: "", status: "running", pause_reason: null, pause_message: null,
    epoch: 0, direction: null, calls_used: 0, tokens_used: 0, ...LIMITS.quick, created_at: "",
  };
  const steps: Step[] = [], questions: string[] = [], answers: string[] = [];
  let items: Draft[] = [];
  const store: Store = {
    claim: async () => (run.status === "running" ? structuredClone(run) : null),
    release: async () => {},
    run: async () => structuredClone(run),
    steps: async () => structuredClone(steps),
    industry: async (slug) => industries.find((i) => i.slug === slug)!,
    comments: async () => [],
    answers: async () => answers,
    photos: async () => [],
    items: async () => structuredClone(items).sort((a, b) => a.item_key.localeCompare(b.item_key)),
    startStep: async (r, p) => {
      let s = steps.find((x) => x.step_key === p.key);
      if (!s) steps.push((s = { id: p.key, epoch: 0, step_key: p.key, stage: p.stage, round: p.round, agent_slug: p.agentSlug, status: "working", status_note: null, output: null, provider: null, model: null, skills_used: [], tokens: 0, started_at: new Date().toISOString() }));
      s.status = "working";
      return structuredClone(s);
    },
    updateStep: async (id, patch) => void Object.assign(steps.find((s) => s.id === id)!, patch),
    reserveCall: async () => run.calls_used < run.call_limit && Boolean(++run.calls_used),
    settleCall: async (_, refund, tokens) => { if (refund) run.calls_used--; run.tokens_used += tokens; },
    saveDrafts: async (_, __, version, drafts) => {
      for (const d of drafts) items = [...items.filter((i) => i.item_key !== d.plan.key), { id: d.plan.key, item_key: d.plan.key, channel: d.plan.channel, format: d.plan.format, purpose: d.plan.purpose, suggested_date: d.plan.date, body: d.body as Body, version, issues: [] }];
    },
    saveChecks: async (_, __, checks) => { for (const c of checks) items.find((i) => i.item_key === c.key)!.issues = c.issues; },
    saveTimes: async (_, __, times) => { for (const t of times) Object.assign(items.find((i) => i.item_key === t.key)!, { suggested_date: t.date, time: t.time }); },
    markRan: async () => {},
    say: async () => {},
    pause: async (_, reason, message) => void Object.assign(run, { status: "paused", pause_reason: reason, pause_message: message }),
    complete: async () => void (run.status = "completed"),
  };

  const prompts: number[] = [];
  const watched: typeof generate = (r) => { prompts.push(estimateTokens(r.system + r.prompt)); return generate(r); };
  const started = Date.now(), pauses: string[] = [];
  let waited = 0;
  for (let i = 0; i < 120; i++) {
    const result = await advance(run.id, store, watched, TODAY);
    if (result === "completed") break;
    if (result !== "stopped") continue;
    if (run.pause_reason === "quota" || run.pause_reason === "error") {
      // The owner would wait a little and press Resume. Saved steps are kept, so nothing is made twice.
      pauses.push(run.pause_message ?? "");
      if (pauses.length > 20 || /daily|per day|tomorrow/i.test(run.pause_message ?? "")) break;
      const wait = /busy|limit|in time/i.test(run.pause_message ?? "") ? 45_000 : 2_000;
      await new Promise((ok) => setTimeout(ok, wait));
      waited += wait;
      Object.assign(run, { status: "running", pause_reason: null, pause_message: null });
      continue;
    }
    if (run.pause_reason !== "owner") break;
    // The owner gives the stay date if asked, and skips the rest. No answer adds a fact one version would not have.
    const open = questionsFor(run, researchFrom(steps), answers, TODAY);
    questions.push(...open.map((q) => q.text));
    answers.push(formatAnswers(open, Object.fromEntries(open.map((q) => [q.text, q.kind === "date" ? b.stay : ""]))));
    Object.assign(run, { status: "running", pause_reason: null, pause_message: null });
  }
  const done = { label, facts: b.facts, brief: b.id, goal: b.goal, model: MODEL, ran_at: new Date(started).toISOString(), status: run.status, stopped_because: run.pause_message, seconds: Math.round((Date.now() - started - waited) / 1000), pauses, calls: run.calls_used, tokens: run.tokens_used, prompts, questions, steps, items };
  // The check step and the choice of team use no AI, so they have no model.
  const mixed = oneModel(steps.filter((s) => s.agent_slug), MODEL);
  return { ...done, mixed, score: score(done) };
}

async function main() {
  mkdirSync("bench/results", { recursive: true });
  const all: Brief[] = only === "others" ? OTHERS : only === PRACTICE.id ? [PRACTICE] : BRIEFS.filter((x) => !only || x.id === only);
  for (const b of all) {
    const r = await runBrief(b);
    writeFileSync(`bench/results/${label}-${b.id}.json`, `${JSON.stringify(r, null, 2)}\n`);
    console.log(b.id, r.status, r.stopped_because ?? "", r.mixed.length ? `MIXED MODELS: ${r.mixed}` : "one model", r.score);
    if (r.status !== "completed") process.exitCode = 1;
  }
}
main();
