import { agentName } from "./engine/names";
import type { Coordination, Refinement, Step, Strategy, Times } from "./engine/types";

// Shapes saved by the first version.
type OldCritique = { reviews: { key: string; verdict: string; weakest_line: string; fix: string }[] };
type OldCompliance = { checks: { key: string; verdict: string; issues: { problem: string }[] }[] };

export type Decision = { id: string; at: string; who: string; what: string; why: string; ai: string | null };
type Source = {
  steps: (Pick<Step, "id" | "stage" | "status" | "agent_slug" | "output" | "provider" | "model" | "status_note" | "started_at"> & { finished_at?: string | null })[];
  agents: { slug: string; name: string }[];
  redirects: { id: string; body: string; created_at: string }[];
  approvals: { id: string; decision: string; note: string | null; version: number; created_at: string; title: string }[];
};

const RULE = "Sabhya, by rule";
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

/** Builds the log from saved work, so it always matches what really happened. Oldest first. */
export function decisions({ steps, agents, redirects, approvals }: Source): Decision[] {
  const name = (slug: string | null) => agentName(slug, agents);
  const out: Decision[] = [];

  for (const s of steps) {
    if (s.status !== "done" || !s.output) continue;
    const at = s.finished_at ?? s.started_at;
    const ai = s.model ? `${s.model}${s.status_note ? `, because: ${s.status_note}` : ""}` : null;
    const add = (key: string | number, what: string, why: string, who = name(s.agent_slug)) => out.push({ id: `${s.id}-${key}`, at, who, what, why: clean(why) || "No reason was given.", ai: who === RULE ? null : ai });

    if (s.stage === "coordinate" && (s.output as Coordination).playbooks)
      add("playbooks", `Opened the playbooks: ${(s.output as Coordination).playbooks!.map((x) => x.replace("industry/", "").replace("-", " ")).join(", ")}`, "They match your business, channels and formats.", RULE);
    else if (s.stage === "coordinate")
      for (const p of (s.output as Coordination).picks) add(p.agent, `Chose the ${name(p.agent)}`, p.reason, p.added_by === "coordinator" ? "Coordinator" : RULE);
    if (s.stage === "strategy" && "items" in (s.output as object)) {
      const plan = s.output as Strategy;
      add("theme", `Set the theme: ${clean(plan.theme)}`, plan.brief);
      for (const i of plan.items) add(i.key, `Planned a ${i.format === "reel_script" ? "reel" : i.format}: ${clean(i.angle)}`, i.purpose);
    }
    if (s.stage === "refine" && "reviews" in (s.output as object))
      for (const r of (s.output as Refinement).reviews)
        r.fixes.forEach((f, n) => add(`${r.key}-${n}`, `Asked for a change to ${r.key.replace("item-", "draft ")}`, `${f.quote ? `“${clean(f.quote)}”: ` : ""}${f.problem} ${f.fix}`));
    if (s.stage === "publish" && "times" in (s.output as object))
      for (const t of (s.output as Times).times) add(t.key, `Suggested ${t.time} for ${t.key.replace("item-", "draft ")}`, t.reason);
    if (s.stage === "critique")
      for (const r of (s.output as OldCritique).reviews)
        if (r.verdict === "revise") add(r.key, `Sent ${r.key.replace("item-", "draft ")} back for changes`, `${r.weakest_line ? `Weakest line: “${clean(r.weakest_line)}”. ` : ""}${r.fix}`);
    if (s.stage === "compliance")
      for (const c of (s.output as OldCompliance).checks)
        if (c.verdict === "fix") add(c.key, `Flagged ${c.key.replace("item-", "draft ")}`, c.issues.map((i) => i.problem).join(" "));
  }
  for (const r of redirects) out.push({ id: r.id, at: r.created_at, who: "You", what: "Changed the direction", why: clean(r.body), ai: null });
  for (const a of approvals)
    out.push({ id: a.id, at: a.created_at, who: "You", what: `${a.decision === "approved" ? "Approved" : "Rejected"} “${clean(a.title)}”, version ${a.version}`, why: a.note ? clean(a.note) : "You did not add a reason.", ai: null });

  return out.sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
}
