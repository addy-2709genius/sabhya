import { allPlaybooks, checkTeam, readTeam } from "../lib/team";

const problems = checkTeam();
if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join("\n"));
  console.error(`\n${problems.length} problem(s) found.`);
  process.exit(1);
}
console.log(`OK: ${readTeam().length} agents, ${readTeam().flatMap((a) => a.skills).length} skills and ${allPlaybooks().length} playbooks.`);
