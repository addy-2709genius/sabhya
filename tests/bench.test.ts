import { describe, expect, it } from "vitest";
import { overlap, repeatedFacts, score } from "@/bench/score";

describe("benchmark scoring", () => {
  it("measures how much of one line is in another", () => {
    expect(overlap("Parking for three cars is free.", "Free parking for three cars")).toBe(1);
    expect(overlap("Parking for three cars is free.", "Breakfast is home-cooked")).toBe(0);
  });
  it("counts a fact as repeated only after the first agent wrote it", () => {
    const parking = ["Free parking for three cars."];
    expect(repeatedFacts([parking])).toBe(0);
    expect(repeatedFacts([parking, parking, ["Nothing here"]])).toBe(1);
    expect(repeatedFacts([parking, parking, parking])).toBe(2);
  });
  it("counts drafts that pass, drafts off goal and every problem left", () => {
    const issue = (problem: string) => ({ quote: "", problem, suggestion: "", source: "rule" as const });
    const s = score({ calls: 2, tokens: 10, seconds: 1, prompts: [100, 300], steps: [{ agent_slug: "a", stage: "discover", output: { points: [], questions: ["Q?"] } }, { agent_slug: null, stage: "check", output: null }], items: [{ issues: [] }, { issues: [issue("This draft ignores your goal. It never mentions Diwali."), issue("x")] }] });
    expect(s).toMatchObject({ agents_that_worked: 1, prompt_tokens_per_call: 200, questions_asked: 1, drafts: 2, drafts_that_pass: 1, drafts_off_goal: 1, problems_left: 2 });
  });
  it("passes no drafts in a run that did not finish, because its final check never ran", () => {
    const run = { calls: 14, tokens: 10, seconds: 1, prompts: [], steps: [], items: [{ issues: [] }, { issues: [] }] };
    expect(score({ ...run, status: "paused" })).toMatchObject({ drafts: 2, drafts_that_pass: 0 });
    expect(score({ ...run, status: "completed" }).drafts_that_pass).toBe(2);
  });
});
