import { describe, expect, it } from "vitest";
import { filterAgents } from "@/lib/library";
import { allPlaybooks, checkTeam, parseAgent, readTeam } from "@/lib/team";

const team = readTeam();

describe("the team folder", () => {
  it("has 5 agents and 40 skills, with nothing missing or repeated", () => {
    expect(checkTeam()).toEqual([]);
    expect([team.length, team.flatMap((a) => a.skills).length]).toEqual([5, 40]);
  });
  it("has 16 playbooks, one for each of 8 kinds of business", () => {
    expect(allPlaybooks()).toHaveLength(16);
    expect(allPlaybooks().filter((p) => p.startsWith("industry/"))).toHaveLength(8);
  });
  it("catches a missing agent, a repeated skill, an empty brief and an unknown playbook", () => {
    const changed = structuredClone(team).slice(0, 4);
    changed[0].stops = "";
    changed[1].skills[1].slug = changed[1].skills[0].slug;
    changed[2].skills[0].playbook = "magic";
    changed[3].skills.pop();
    const problems = checkTeam(changed).join("\n");
    for (const p of [/expected 5 agents, found 4/, /expected 40 skills, found 31/, /researcher: missing stops/, /duplicate skill name/, /point-first" has no text or an unknown playbook/, /editor: has 7 skills, not 8/]) expect(problems).toMatch(p);
  });
  it("catches a skill line that is not written correctly", () => {
    expect(parseAgent("writer", "# Writer\n\n## Skills\n- no playbook here").skills[0]).toMatchObject({ playbook: "", how: "" });
  });
});

describe("library search", () => {
  const find = (q: string) => filterAgents(team, q);
  it("shows everything without a search", () => {
    expect(find("").reduce((n, a) => n + a.hits.length, 0)).toBe(40);
  });
  it("shows only the skills that match, or all of an agent's skills if the agent matches", () => {
    const [a] = find("condition kept");
    expect([a.slug, a.hits.map((h) => h.slug)]).toEqual(["editor", ["condition-kept"]]);
    expect(find("scheduler")[0].hits).toHaveLength(8);
    expect(find("zzz")).toEqual([]);
  });
});
