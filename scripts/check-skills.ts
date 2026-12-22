import { agents } from "../seed/agents";
import { industries } from "../seed/industries";
import { skills } from "../seed/skills";
import { checkSeed } from "../lib/seed-check";

const problems = checkSeed(agents, skills, industries.map((i) => i.slug));
if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join("\n"));
  console.error(`\n${problems.length} problem(s) found.`);
  process.exit(1);
}
console.log(`OK: ${agents.length} agents and ${skills.length} skills. No duplicates or missing fields.`);
