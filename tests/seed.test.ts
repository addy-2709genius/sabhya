import { describe, expect, it } from "vitest";
import { checkAgents, readAgents, readMarkdown } from "@/lib/agent-file";
import { filterAgents } from "@/lib/library";

const agents = readAgents();

describe("agents-and-skills-44", () => {
  it("has 44 agents and 440 skills, the same in agents.json and the .md files", () => {
    expect(checkAgents(agents, readMarkdown())).toEqual([]);
    expect([agents.length, agents.flatMap((a) => a.skills).length]).toEqual([44, 440]);
  });
  it("catches a renamed, missing, duplicate or drifted entry", () => {
    const changed = structuredClone(agents);
    changed[0].skills[0].how = "Rewritten.";
    changed[1].skills[1].name = changed[1].skills[0].name;
    changed[2].when = "sometimes";
    const problems = checkAgents(changed.slice(0, 43), readMarkdown()).join("\n");
    for (const p of [/expected 44 agents, found 43/, /brief-reader: agents.json and the .md file differ/, /duplicate skill name/, /unknown rule "sometimes"/]) expect(problems).toMatch(p);
  });
});

describe("library filters", () => {
  const all = agents.map((a) => ({ slug: a.id, name: a.name, role: a.job, stage: a.stage, runs_when: a.when, core: a.core, skills: a.skills.map((s) => ({ slug: s.name, how: s.how })) }));
  const find = (f: object) => filterAgents(all, { q: "", stage: "", when: "", run: "", ...f });
  it("shows everything without filters", () => {
    expect(find({}).reduce((n, a) => n + a.hits.length, 0)).toBe(440);
  });
  it("filters by stage, rule and run type together", () => {
    expect(find({ stage: "refine", when: "industry" })).toHaveLength(7);
    expect(find({ when: "local" }).map((a) => a.slug)).toEqual(["language-writer", "language-checker"]);
    expect(find({ run: "quick" }).every((a) => a.core)).toBe(true);
  });
  it("searches skills and shows only the ones that match", () => {
    const [a] = find({ q: "emoji restraint" });
    expect([a.slug, a.hits.map((h) => h.slug)]).toEqual(["instagram-writer", ["emoji-restraint"]]);
    expect(find({ q: "devil" })[0].hits).toHaveLength(10);
    expect(find({ q: "zzz" })).toEqual([]);
  });
});
