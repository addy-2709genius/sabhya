import type { AgentSeed } from "../seed/agents";
import type { SkillSeed } from "../seed/skills";

const STOP = new Set("a an and are as at be before by do does for from in is it its of on one or that the then this to when with you your".split(" "));

function words(s: string) {
  return new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)));
}

/** Shared words as a share of all words: 0 is unrelated, 1 is identical. */
export function similarity(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared);
}

const skillText = (s: SkillSeed) => [s.name, s.when_to_use, ...s.steps].join(" ");

export function checkSeed(agents: AgentSeed[], skills: SkillSeed[], industries: string[]): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const names = new Set<string>();
  const tags = new Set(["all", ...industries]);

  for (const s of skills) {
    const at = `skill ${s.slug || "(no slug)"}`;
    for (const f of ["slug", "name", "domain", "when_to_use", "input", "output_format"] as const)
      if (!s[f]?.trim()) problems.push(`${at}: missing ${f}`);
    if (slugs.has(s.slug)) problems.push(`${at}: duplicate slug`);
    if (names.has(s.name.toLowerCase())) problems.push(`${at}: duplicate name`);
    slugs.add(s.slug);
    names.add(s.name.toLowerCase());
    if (!s.industry_tags?.length) problems.push(`${at}: missing industry_tags`);
    for (const t of s.industry_tags ?? []) if (!tags.has(t)) problems.push(`${at}: unknown industry tag "${t}"`);
    for (const f of s.applies_to ?? []) if (!["post", "reel_script"].includes(f)) problems.push(`${at}: unknown format "${f}"`);
    if ((s.steps?.length ?? 0) < 3) problems.push(`${at}: needs at least 3 steps`);
    if (s.steps?.some((x) => x.trim().length < 15)) problems.push(`${at}: has a step that is too short to follow`);
  }

  for (let i = 0; i < skills.length; i++)
    for (let j = i + 1; j < skills.length; j++) {
      const score = similarity(skillText(skills[i]), skillText(skills[j]));
      if (score >= 0.5) problems.push(`skills ${skills[i].slug} and ${skills[j].slug}: near-duplicates (${score.toFixed(2)})`);
    }

  const used = new Set<string>();
  const agentSlugs = new Set<string>();
  for (const a of agents) {
    const at = `agent ${a.slug || "(no slug)"}`;
    for (const f of ["slug", "name", "role", "goal", "instructions", "output_format", "stop_condition"] as const)
      if (!a[f]?.trim()) problems.push(`${at}: missing ${f}`);
    if (agentSlugs.has(a.slug)) problems.push(`${at}: duplicate slug`);
    agentSlugs.add(a.slug);
    if (!a.skills.length) problems.push(`${at}: has no skills`);
    for (const s of a.skills) {
      used.add(s);
      if (!slugs.has(s)) problems.push(`${at}: unknown skill "${s}"`);
    }
  }
  for (const s of slugs) if (!used.has(s)) problems.push(`skill ${s}: not used by any agent`);
  return problems;
}
