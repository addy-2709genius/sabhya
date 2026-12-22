import type { AgentStage } from "./engine/types";

export const STAGE_NAMES: Record<AgentStage, string> = { discover: "Discover", strategy: "Strategy", create: "Create", refine: "Refine", publish: "Publish" };

type Entry = { slug: string; name: string; role: string; skills: { slug: string; how: string }[] };

/** Every word must match. If the agent itself matches, all its skills are shown; otherwise only the skills that match. */
export function filterAgents<A extends Entry>(agents: A[], q: string): (A & { hits: A["skills"] })[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  return agents.flatMap((a) => {
    const hits = match(`${a.name} ${a.role}`) ? a.skills : a.skills.filter((s) => match(`${s.slug.replace(/-/g, " ")} ${s.slug} ${s.how}`));
    return hits.length ? [{ ...a, hits }] : [];
  });
}
