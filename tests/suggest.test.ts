import { describe, expect, it } from "vitest";
import { goalTopic } from "@/lib/engine/goal";
import { dateChoices, readSuggestions, suggestProblem } from "@/lib/suggest";

const facts = ["Four rooms with a veranda.", "Valley room: ₹4,200 a night", "Breakfast included"];
const dates = dateChoices("2026-12-22");
const id = (label: RegExp) => dates.find((d) => label.test(d.label))!.id;
const one = (over = {}) => ({ goal: "Fill the Valley room", reason: "It has breakfast included.", date_id: id(/Republic/), fact_numbers: [2, 3], ...over });

describe("campaign suggestions", () => {
  it("offers only certain dates, with posting days that have not passed", () => {
    expect(dates.map((d) => d.label.split(",")[0])).toEqual(["New Year’s Eve", "New Year", "Republic Day", "Valentine’s Day", "Women’s Day", "An ordinary week", "An ordinary week", "An ordinary week"]);
    expect(dates[0]).toMatchObject({ post_from: "2026-12-22", post_until: "2026-12-31" });
    expect(dates.at(-3)).toMatchObject({ post_from: "2026-12-28", post_until: "2027-01-03" });
    expect(new Date(dateChoices("2026-12-21").at(-3)!.post_from).getUTCDay()).toBe(1);
  });
  it("refuses an idea with an unknown date, no fact, or a number nobody gave", () => {
    const check = (over: object) => suggestProblem({ suggestions: [one(), one(), one(over)] }, dates, facts);
    expect(check({})).toBeNull();
    expect(check({ date_id: "date-99" })).toMatch(/date/);
    expect(check({ fact_numbers: [9] })).toMatch(/not based on a fact/);
    expect(check({ reason: "Bookings rise 40 percent." })).toMatch(/number/);
    expect(check({ goal: "Offer a New Year family package" })).toMatch(/invented an offer/);
    expect(suggestProblem({ suggestions: [one(), one(), one({ goal: "Promote our breakfast package" })] }, dates, [...facts, "Breakfast package for two"])).toBeNull();
    expect(suggestProblem({ suggestions: [one()] }, dates, facts)).toMatch(/fewer/);
  });
  it("shows the owner's own words as the source, and always names the occasion", () => {
    const [a, b] = readSuggestions({ suggestions: [one(), one({ goal: "Plan Republic Day breakfasts.", date_id: id(/Republic/) })] }, dates, facts);
    expect(a).toMatchObject({ goal: "Fill the Valley room for Republic Day", facts: ["Valley room: ₹4,200 a night", "Breakfast included"], post_until: "2027-01-26" });
    expect(b.goal).toBe("Plan Republic Day breakfasts");
    expect(goalTopic({ goal: a.goal, direction: null, brand_snapshot: { name: "", location: "" } })?.names).toEqual(["Republic Day"]);
  });
});
