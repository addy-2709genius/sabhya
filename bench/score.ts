import { FACTS } from "./briefs";
import type { Issue, Step } from "../lib/engine/types";

/** Everything here is counted by code. Whether a post is good to read is for a person to judge. */
type Result = { status?: string; facts?: string[]; calls: number; tokens: number; seconds: number; prompts: number[]; steps: Pick<Step, "agent_slug" | "stage" | "output">[]; items: { issues: Issue[] }[] };

const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}₹]+/gu) ?? []).filter((w) => w.length > 3 || /\d/.test(w)));
/** How much of `a` is also in `b`, from 0 to 1. */
export function overlap(a: string, b: string) {
  const x = words(a), y = words(b);
  return x.size ? [...x].filter((w) => y.has(w)).length / x.size : 0;
}
const LIKE = 0.6;

/** For each owner fact, how many agents wrote it out again in their notes. The first is useful, the rest are repeats. */
export function repeatedFacts(notes: string[][], facts = FACTS) {
  return facts.reduce((n, fact) => n + Math.max(0, notes.filter((points) => points.some((p) => overlap(fact, p) >= LIKE)).length - 1), 0);
}

export function score(r: Result) {
  const worked = r.steps.filter((s) => s.agent_slug);
  const notes = worked.filter((s) => s.stage === "discover" || s.stage === "strategy").map((s) => (s.output as { points?: string[] } | null)?.points ?? []);
  const asked = worked.flatMap((s) => (s.output as { questions?: string[] } | null)?.questions ?? []);
  const issues = r.items.flatMap((i) => i.issues);
  return {
    agents_that_worked: new Set(worked.map((s) => s.agent_slug)).size,
    calls: r.calls,
    tokens: r.tokens,
    seconds: r.seconds,
    prompt_tokens_per_call: r.prompts.length ? Math.round(r.prompts.reduce((a, b) => a + b, 0) / r.prompts.length) : 0,
    questions_asked: asked.length,
    repeated_facts: repeatedFacts(notes, r.facts),
    drafts: r.items.length,
    // The final check never ran in a run that did not finish, so none of its drafts passed.
    drafts_that_pass: r.status && r.status !== "completed" ? 0 : r.items.filter((i) => !i.issues.length).length,
    drafts_off_goal: r.items.filter((i) => i.issues.some((x) => x.problem.startsWith("This draft ignores your goal"))).length,
    problems_left: issues.length,
  };
}
