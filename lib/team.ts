import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { AgentStage, Channel, Format, Skill } from "./engine/types";

/** Reads the team/ folder: five agents, their skills and the playbooks. The markdown is the only source. */
export const STAGES = ["discover", "strategy", "create", "refine", "publish"] as const;
export const AGENTS = ["researcher", "strategist", "writer", "editor", "scheduler"] as const;
export type AgentId = (typeof AGENTS)[number];
export type TeamSkill = Skill & { playbook: string };
export type TeamAgent = { slug: AgentId; name: string; stage: AgentStage; role: string; input: string; output: string; stops: string; never: string; sort: number; skills: TeamSkill[] };

const DIR = path.join(process.cwd(), "team");
const read = (...file: string[]) => readFileSync(path.join(DIR, ...file), "utf8");
const bullets = (text: string) => text.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim());

export function parseAgent(slug: AgentId, text: string): TeamAgent {
  const [head, skills = ""] = text.split(/^## Skills$/m);
  const field = (name: string) => head.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1].trim() ?? "";
  return {
    slug, name: head.match(/^# (.+)$/m)?.[1].trim() ?? "", stage: field("stage") as AgentStage, role: field("job"),
    input: field("input"), output: field("output"), stops: field("stops"), never: field("never"), sort: AGENTS.indexOf(slug),
    skills: bullets(skills).map((l) => {
      const m = l.match(/^([a-z-]+) \(([a-z]+)\): (.+)$/);
      return m ? { slug: m[1], playbook: m[2], how: m[3] } : { slug: l, playbook: "", how: "" };
    }),
  };
}

let team: TeamAgent[] | undefined;
export const readTeam = () => (team ??= AGENTS.map((slug) => parseAgent(slug, read("agents", `${slug}.md`))));

/** Which industry playbook a business gets. Places to stay have no playbook of their own yet, so they use the general one. */
const INDUSTRY: Record<string, string> = {
  fintech: "finance", retail: "retail", restaurant: "restaurant", clinic: "clinic", education: "education", property: "property", agency: "agency",
};
type Choice = { industry: string; channels: Channel[]; formats: Format[]; language: string };

/** The playbooks one campaign needs, chosen by code. No AI is asked, and no other playbook is loaded. */
export function playbooksFor(c: Choice): string[] {
  return [
    "company", "workflow", `industry/${INDUSTRY[c.industry] ?? "local"}`, ...c.channels,
    ...c.formats.flatMap((f) => (f === "carousel" ? ["carousel"] : f === "reel_script" ? ["reel"] : [])),
    ...(c.language ? ["local-language"] : []),
  ];
}

/** The lines under one heading of a playbook. */
export function section(text: string, heading: string): string[] {
  const part = text.split(/^## /m).slice(1).find((s) => s.split("\n")[0].trim() === heading);
  return part ? bullets(part) : [];
}

/** What one agent reads: the lines for everyone, and the lines for its own name. */
export function playbookText(agentName: string, names: string[]): string {
  return names.flatMap((n) => {
    const text = read("playbooks", `${n}.md`);
    const lines = [...section(text, "Everyone"), ...section(text, agentName)];
    return lines.length ? [`${text.match(/^# (.+)$/m)![1]}:\n${lines.map((l) => `- ${l}`).join("\n")}`] : [];
  }).join("\n\n");
}

export const allPlaybooks = () =>
  ["", "industry"].flatMap((d) => readdirSync(path.join(DIR, "playbooks", d)).filter((f) => f.endsWith(".md")).map((f) => path.posix.join(d, f.replace(/\.md$/, ""))));

const KINDS = ["workflow", "company", "industry", "channel", "format"];

/** Everything that must be true of the folder. Used by the tests, the loader and `npm run check:skills`. */
export function checkTeam(agents = readTeam()): string[] {
  const problems: string[] = [];
  const once = (what: string, list: string[]) => list.filter((x, i) => list.indexOf(x) !== i).forEach((x) => problems.push(`duplicate ${what}: ${x}`));
  const skills = agents.flatMap((a) => a.skills);
  if (agents.length !== 5) problems.push(`expected 5 agents, found ${agents.length}`);
  if (skills.length !== 40) problems.push(`expected 40 skills, found ${skills.length}`);
  once("skill name", skills.map((s) => s.slug));
  once("skill text", skills.map((s) => s.how));
  for (const a of agents) {
    for (const f of ["name", "role", "input", "output", "stops", "never"] as const) if (!a[f]) problems.push(`${a.slug}: missing ${f}`);
    if (a.stage !== STAGES[a.sort]) problems.push(`${a.slug}: wrong stage "${a.stage}"`);
    if (a.skills.length !== 8) problems.push(`${a.slug}: has ${a.skills.length} skills, not 8`);
    for (const s of a.skills) if (!s.how || !KINDS.includes(s.playbook)) problems.push(`${a.slug}: the skill "${s.slug}" has no text or an unknown playbook`);
  }
  const names = [...agents.map((a) => a.name), "Everyone"];
  for (const p of allPlaybooks())
    for (const h of read("playbooks", `${p}.md`).matchAll(/^## (.+)$/gm)) if (!names.includes(h[1].trim())) problems.push(`playbook ${p}: nobody reads the part called "${h[1]}"`);
  return problems;
}
