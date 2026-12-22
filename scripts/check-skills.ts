import { checkAgents, readAgents, readMarkdown } from "../lib/agent-file";

const agents = readAgents();
const problems = checkAgents(agents, readMarkdown());
if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join("\n"));
  console.error(`\n${problems.length} problem(s) found.`);
  process.exit(1);
}
console.log(`OK: ${agents.length} agents and ${agents.flatMap((a) => a.skills).length} skills. No duplicates, and agents.json matches the .md files.`);
