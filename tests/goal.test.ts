import { describe, expect, it } from "vitest";
import { goalIssues, goalRule, goalTopic } from "@/lib/engine/goal";
import type { Body } from "@/lib/engine/types";
import { upcoming } from "@/lib/occasions";

const brand = { name: "Pine Veranda", location: "Kasauli, Himachal Pradesh" };
const run = (goal: string, direction: string | null = null) => ({ goal, direction, brand_snapshot: brand });
const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "Tea on the veranda", caption: "Four rooms among the pines.", hashtags: [], image_idea: "", scenes: [], slides: [], ...over });
const fails = (goal: string, over: Partial<Body>, direction?: string) => goalIssues(body(over), run(goal, direction)).length > 0;
const NY = "i want to plan new year for my homestay";

describe("a post must do what the owner asked for", () => {
  // The same goal and the same kinds of posts as the run that passed when it should not have.
  it("fails every post in a New Year run where no post mentions New Year", () => {
    const run929 = [
      { hook: "Find your escape in the hills.", caption: "Surrounded by pine trees, this homestay has four rooms. Send us a message to ask about the property.", hashtags: ["#Kasauli"] },
      { hook: "Planning a group trip?", caption: "Four rooms for up to ten guests.", scenes: [{ seconds: 4, shot: "Rooms", voice: "Planning a group trip?", on_screen: "Bring the whole group" }] },
      { hook: "Step outside to mountain views.", caption: "The lawn is ready for your celebrations." },
    ];
    for (const b of run929) expect(goalIssues(body(b), run(NY))[0].problem).toBe("This draft ignores your goal. It never mentions New Year.");
  });
  it("passes a post that names the occasion or its date, anywhere readers see it", () => {
    for (const over of [{ hook: "Your New Year, unhurried" }, { caption: "Wake up here on 1st January." }, { caption: "Spend Dec 31 by the fire." }, { slides: ["a", "New Year’s Eve menu"] }, { local_caption: "नए साल की शुरुआत पहाड़ों में" }, { scenes: [{ seconds: 3, shot: "", voice: "", on_screen: "New Year 2027" }] }])
      expect(fails(NY, over), JSON.stringify(over)).toBe(false);
  });
  it("does not count a hashtag, a working title or a photo idea", () => {
    expect(fails(NY, { hashtags: ["#NewYear"], title: "New Year post", image_idea: "New Year lights" })).toBe(true);
    expect(fails(NY, { caption: "This is a new house, 15 years old. Call 1 January Road." })).toBe(false);
    expect(fails(NY, { caption: "We are new here and open all year. Closed on 11 January." })).toBe(true);
  });
  it("checks goals with no occasion by their own words", () => {
    const goal = "Get more bookings for our weekday lunch thali";
    expect(goalTopic(run(goal))?.names).toEqual(["weekday", "lunch", "thali"]);
    expect(fails(goal, { caption: "Lunches from noon." })).toBe(false);
    expect(fails(goal, { caption: "Come for dinner." })).toBe(true);
    expect(fails("Attract couples and families", { caption: "A quiet place for a couple." })).toBe(false);
  });
  it("does not check a goal that is too general, or names only the business itself", () => {
    for (const g of ["I want more customers for my shop", "Fill rooms at Pine Veranda in Kasauli next month"]) expect(goalTopic(run(g)), g).toBeNull();
    expect(goalRule(run("I want more customers"))).toBe("");
  });
  it("follows a new direction when it names a subject", () => {
    expect(fails(NY, { caption: "Join our pottery class." }, "Make it about the pottery class instead")).toBe(false);
    expect(fails(NY, { caption: "Join our pottery class." }, "Make it better")).toBe(true);
    expect(goalTopic(run("Fill rooms after the rush, not Christmas"))?.occasion).toBe(false);
  });
});

describe("dates for suggestions", () => {
  it("lists only dates that are certain, soonest first", () => {
    expect(upcoming("2026-12-22", 60).map((o) => `${o.date} ${o.name}`)).toEqual(["2026-12-25 Christmas", "2026-12-31 New Year’s Eve", "2027-01-01 New Year", "2027-01-26 Republic Day", "2027-02-14 Valentine’s Day"]);
    const all = upcoming("2027-01-01", 365);
    expect(all.find((o) => o.name === "Mother’s Day")?.date).toBe("2027-05-09");
    expect(all.find((o) => o.name === "Father’s Day")?.date).toBe("2027-06-20");
    expect(all.find((o) => o.name === "Friendship Day")?.date).toBe("2027-08-01");
    expect(all.some((o) => /Diwali|Holi|Eid/.test(o.name))).toBe(false);
  });
});
