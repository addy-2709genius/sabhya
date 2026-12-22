import { readFileSync } from "node:fs";
import path from "node:path";
import { rulesOf } from "./engine/when";

/** Reads agents-and-skills-44. The .md files are the source; agents.json must hold the same content. */
export type FileAgent = { id: string; name: string; stage: string; when: string; core: boolean; job: string; skills: { name: string; how: string }[] };
export const STAGES = ["discover", "strategy", "create", "refine", "publish"] as const;
const DIR = path.resolve("agents-and-skills-44");
const MD = ["discover", "strategy", "create", "refine", "publish", "industry"];

export const readAgents = () => JSON.parse(readFileSync(path.join(DIR, "agents.json"), "utf8")) as FileAgent[];

export function readMarkdown(): FileAgent[] {
  return MD.flatMap((f) => readFileSync(path.join(DIR, `${f}.md`), "utf8").split(/^# /m).slice(1)).map((block) => {
    const [head, job, ...rest] = block.trim().split("\n");
    const [id, name, stage, when, core] = head.split("|").map((x) => x.trim());
    return {
      id, name, stage, when, core: core === "core", job: job.trim(),
      skills: rest.filter((l) => l.startsWith("- ")).map((l) => ({ name: l.slice(2, l.indexOf(":")), how: l.slice(l.indexOf(":") + 1).trim() })),
    };
  });
}

const RULE = /^(always|local|industry=.+|channel=(instagram|facebook|linkedin)|format=(post|carousel|reel))$/;

export function checkAgents(agents: FileAgent[], markdown: FileAgent[]): string[] {
  const problems: string[] = [];
  const once = (what: string, list: string[]) => list.filter((x, i) => list.indexOf(x) !== i).forEach((x) => problems.push(`duplicate ${what}: ${x}`));
  const skills = agents.flatMap((a) => a.skills);
  if (agents.length !== 44) problems.push(`expected 44 agents, found ${agents.length}`);
  if (skills.length !== 440) problems.push(`expected 440 skills, found ${skills.length}`);
  once("agent id", agents.map((a) => a.id));
  once("skill name", skills.map((s) => s.name));
  once("skill text", skills.map((s) => s.how));
  for (const a of agents) {
    if (!a.id || !a.name || !a.job) problems.push(`agent ${a.id}: missing text`);
    if (!STAGES.includes(a.stage as never)) problems.push(`agent ${a.id}: unknown stage "${a.stage}"`);
    if (!rulesOf(a.when).every((r) => RULE.test(r))) problems.push(`agent ${a.id}: unknown rule "${a.when}"`);
    if (a.skills.length !== 10) problems.push(`agent ${a.id}: has ${a.skills.length} skills, not 10`);
    if (a.skills.some((s) => !s.name || !s.how)) problems.push(`agent ${a.id}: has an empty skill`);
    const md = markdown.find((m) => m.id === a.id);
    if (JSON.stringify(md) !== JSON.stringify({ id: a.id, name: a.name, stage: a.stage, when: a.when, core: a.core, job: a.job, skills: a.skills.map((s) => ({ name: s.name, how: s.how })) }))
      problems.push(`agent ${a.id}: agents.json and the .md file differ`);
  }
  if (markdown.length !== agents.length) problems.push(`the .md files hold ${markdown.length} agents`);
  return problems;
}
