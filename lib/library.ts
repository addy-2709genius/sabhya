import type { AgentStage } from "./engine/types";
import { rulesOf } from "./engine/when";

export const STAGE_NAMES: Record<AgentStage, string> = { discover: "Discover", strategy: "Strategy", create: "Create", refine: "Refine", publish: "Publish" };
export const WHEN_KINDS = { always: "Every company", industry: "One industry", channel: "One channel", format: "One format", local: "A local language" };

type Entry = { slug: string; name: string; role: string; stage: string; runs_when: string; core: boolean; skills: { slug: string; how: string }[] };

/** Every word must match. If the agent itself matches, all its skills are shown; otherwise only the skills that match. */
export function filterAgents<A extends Entry>(agents: A[], f: { q: string; stage: string; when: string; run: string }): (A & { hits: A["skills"] })[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  return agents.flatMap((a) => {
    if (f.stage && a.stage !== f.stage) return [];
    if (f.when && !rulesOf(a.runs_when).some((r) => r.split("=")[0] === f.when)) return [];
    if (f.run && a.core !== (f.run === "quick")) return [];
    const hits = match(`${a.name} ${a.slug} ${a.role} ${a.runs_when}`) ? a.skills : a.skills.filter((s) => match(`${s.slug.replace(/-/g, " ")} ${s.slug} ${s.how}`));
    return hits.length ? [{ ...a, hits }] : [];
  });
}
