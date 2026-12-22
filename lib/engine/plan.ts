import type { Fix, Refinement, Run, Stage, Step } from "./types";

export type Planned = { key: string; stage: Stage; round: number; agentSlug: string | null };

/** Calls that a change of direction can use: plan, write, review, correct and schedule. */
export const REDO_CALLS = 5;
/** Call and token limits. Each leaves room for retries and one change of direction. */
export const LIMITS = { quick: { call_limit: 14, token_limit: 60_000 }, full: { call_limit: 16, token_limit: 80_000 } };

/** What was found out survives a redirect. Everything after that is redone. "research" is from older runs. */
const SHARED: Stage[] = ["coordinate", "discover", "research"];

/** The whole workflow. Code runs it in this order, so no agent decides who works next. */
const ORDER: Planned[] = [
  { key: "coordinate", stage: "coordinate", round: 0, agentSlug: null },
  { key: "discover:researcher", stage: "discover", round: 0, agentSlug: "researcher" },
  { key: "strategy:strategist", stage: "strategy", round: 0, agentSlug: "strategist" },
  { key: "create:writer", stage: "create", round: 0, agentSlug: "writer" },
  { key: "refine:editor", stage: "refine", round: 0, agentSlug: "editor" },
  // The one correction. Skipped when nothing needs fixing, and never repeated.
  { key: "refine:writer", stage: "refine", round: 1, agentSlug: "writer" },
  { key: "check", stage: "check", round: 0, agentSlug: null },
  { key: "publish:scheduler", stage: "publish", round: 0, agentSlug: "scheduler" },
];

export function currentSteps<T extends { stage: Stage; epoch: number }>(run: { epoch: number }, steps: T[]): T[] {
  return steps.filter((s) => SHARED.includes(s.stage) || s.epoch === run.epoch);
}

/** Every fix that was asked for, by the Editor or by code. */
export function fixesOf(steps: Pick<Step, "stage" | "status" | "output">[]): (Fix & { key: string })[] {
  return steps
    .filter((s) => s.stage === "refine" && s.status === "done" && s.output && "reviews" in (s.output as object))
    .flatMap((s) => (s.output as Refinement).reviews.flatMap((r) => r.fixes.map((f) => ({ ...f, key: r.key }))));
}

/** Decides what to do next, from saved steps only. Null means the run is finished. */
export function nextStep(run: Pick<Run, "epoch">, steps: Step[]): Planned | null {
  const finished = currentSteps(run, steps).filter((s) => s.status === "done");
  const done = new Set(finished.map((s) => s.step_key));
  return ORDER.find((p) => !done.has(p.key) && (p.key !== "refine:writer" || fixesOf(finished).length > 0)) ?? null;
}
