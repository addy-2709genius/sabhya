import type { Agent, Coordination, Critique, Pick, Run, Stage, Step } from "./types";

export const MAX_REVISIONS = 2;
export const MIN_AGENTS = 4;
export const MAX_AGENTS = 7;
const REQUIRED: Agent["stage"][] = ["research", "strategy", "draft", "critique", "compliance"];

export type Planned = { key: string; stage: Stage; round: number; agentSlug: string | null };

/** Research and team choice survive a redirect. Everything after them is redone. */
const SHARED: Stage[] = ["coordinate", "research"];

export function currentSteps(run: Only<Run, "epoch">, steps: Step[]) {
  return steps.filter((s) => SHARED.includes(s.stage) || s.epoch === run.epoch);
}
type Only<T, K extends keyof T> = { [P in K]: T[P] };

/** Decides what to do next, from saved steps only. Null means the run is finished. */
export function nextStep(
  run: Only<Run, "epoch" | "calls_used" | "call_limit">,
  steps: Step[],
  agents: Only<Agent, "slug" | "stage">[],
): Planned | null {
  const done = new Map(currentSteps(run, steps).filter((s) => s.status === "done").map((s) => [s.step_key, s]));
  const left = run.call_limit - run.calls_used;

  const coordinate = done.get("coordinate");
  if (!coordinate) return { key: "coordinate", stage: "coordinate", round: 0, agentSlug: null };

  const picks = (coordinate.output as Coordination).picks.map((p) => p.agent);
  const team = (stage: Agent["stage"]) => picks.filter((slug) => agents.some((a) => a.slug === slug && a.stage === stage));

  for (const stage of ["research", "strategy", "draft"] as const)
    for (const slug of team(stage)) {
      const key = `${stage}:${slug}`;
      if (!done.has(key)) return { key, stage, round: 0, agentSlug: slug };
    }

  const critic = team("critique")[0];
  const writer = team("draft")[0];
  for (let round = 1; round <= MAX_REVISIONS; round++) {
    const critique = done.get(`critique:${round}`);
    if (!critique) {
      // Always keep one call for the compliance check. A second review is only useful if a revision can follow.
      if (left >= (round === 1 ? 2 : 3)) return { key: `critique:${round}`, stage: "critique", round, agentSlug: critic };
      break;
    }
    if (!(critique.output as Critique).reviews.some((r) => r.verdict === "revise")) break;
    if (!done.has(`revise:${round}`)) {
      if (left >= 2) return { key: `revise:${round}`, stage: "revise", round, agentSlug: writer };
      break;
    }
  }

  if (!done.has("compliance")) return { key: "compliance", stage: "compliance", round: 0, agentSlug: team("compliance")[0] };
  return null;
}

/** Keeps the coordinator's valid choices and adds any agent the workflow cannot run without. */
export function settleTeam(picks: { agent: string; reason: string }[], agents: Agent[]): Pick[] {
  const known = new Map(agents.map((a) => [a.slug, a]));
  const team: Pick[] = [];
  for (const p of picks)
    if (known.has(p.agent) && !team.some((t) => t.agent === p.agent))
      team.push({ agent: p.agent, reason: p.reason, added_by: "coordinator" });

  const has = (stage: string) => team.some((t) => known.get(t.agent)!.stage === stage);
  const missing = REQUIRED.filter((s) => !has(s)).map((s) => agents.find((a) => a.stage === s)!);
  const optional = team.filter((t) => !REQUIRED.includes(known.get(t.agent)!.stage));
  while (team.length + missing.length > MAX_AGENTS && optional.length) team.splice(team.indexOf(optional.pop()!), 1);
  for (const a of missing) team.push({ agent: a.slug, reason: "Every run needs this step.", added_by: "rule" });

  const order = ["research", "strategy", "draft", "critique", "compliance"];
  return team.sort((a, b) => order.indexOf(known.get(a.agent)!.stage) - order.indexOf(known.get(b.agent)!.stage));
}
