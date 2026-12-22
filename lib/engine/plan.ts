import { writerFor } from "./select";
import type { Agent, Coordination, Refinement, Run, Stage, Step, Strategy } from "./types";

export type Planned = { key: string; stage: Stage; round: number; agentSlug: string | null };

/** The team and what it learned survive a redirect. Everything after that is redone. "research" is from older runs. */
const SHARED: Stage[] = ["coordinate", "discover", "research"];

export function currentSteps<T extends { stage: Stage; epoch: number }>(run: { epoch: number }, steps: T[]): T[] {
  return steps.filter((s) => SHARED.includes(s.stage) || s.epoch === run.epoch);
}

/** Every fix the reviewers asked for, with who asked. */
export function fixesOf(steps: Pick<Step, "stage" | "status" | "agent_slug" | "output">[]) {
  return steps
    .filter((s) => s.stage === "refine" && s.status === "done" && s.output && "reviews" in (s.output as object))
    .flatMap((s) => (s.output as Refinement).reviews.flatMap((r) => r.fixes.map((f) => ({ ...f, key: r.key, by: s.agent_slug! }))));
}

/** Decides what to do next, from saved steps only. Null means the run is finished. */
export function nextStep(run: Pick<Run, "epoch">, steps: Step[], agents: Pick<Agent, "slug" | "stage" | "sort">[]): Planned | null {
  const finished = currentSteps(run, steps).filter((s) => s.status === "done");
  const done = new Map(finished.map((s) => [s.step_key, s]));
  const coordinate = done.get("coordinate");
  if (!coordinate) return { key: "coordinate", stage: "coordinate", round: 0, agentSlug: null };

  const picked = new Set((coordinate.output as Coordination).picks.map((p) => p.agent));
  const plan = (done.get("strategy:chair")?.output as Strategy | undefined)?.items ?? [];
  const check: Planned = { key: "check", stage: "check", round: 0, agentSlug: null };
  const needed = (slug: string) => {
    if (slug === "chief-editor") return fixesOf(finished).length > 0;
    if (slug === "reel-director") return plan.some((i) => i.format === "reel_script");
    if (slug.endsWith("-writer") && slug !== "language-writer" || slug === "reel-scriptwriter") return plan.some((i) => writerFor(i) === slug);
    return true;
  };

  for (const a of agents.filter((x) => picked.has(x.slug)).sort((x, y) => x.sort - y.sort)) {
    const key = `${a.stage}:${a.slug}`;
    if (done.has(key)) continue;
    if (a.stage === "publish" && !done.has("check")) return check;
    if (needed(a.slug)) return { key, stage: a.stage, round: 0, agentSlug: a.slug };
  }
  return done.has("check") ? null : check;
}
