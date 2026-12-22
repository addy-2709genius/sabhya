import { describe, expect, it } from "vitest";
import { checkSeed } from "@/lib/seed-check";
import { agents } from "@/seed/agents";
import { industries } from "@/seed/industries";
import { skills } from "@/seed/skills";

const tags = industries.map((i) => i.slug);

describe("seed data", () => {
  it("has 5 agents and 10 skills with no problems", () => {
    expect(checkSeed(agents, skills, tags)).toEqual([]);
    expect([agents.length, skills.length]).toEqual([5, 10]);
  });
  it("catches near-duplicates and missing fields", () => {
    const copy = { ...skills[0], slug: "copy", name: "A renamed copy" };
    const empty = { ...skills[1], slug: "empty", name: "Empty", when_to_use: "", steps: [] };
    const problems = checkSeed(agents, [...skills, copy, empty], tags).join("\n");
    expect(problems).toMatch(/copy: near-duplicates/);
    expect(problems).toMatch(/skill empty: missing when_to_use/);
    expect(problems).toMatch(/skill empty: needs at least 3 steps/);
  });
});
