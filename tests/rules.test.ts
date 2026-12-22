import { z } from "zod";
import { timesSchema } from "@/lib/engine/types";
import { describe, expect, it } from "vitest";
import { oneModel } from "@/lib/benchmark";
import { ruleIssues } from "@/lib/engine/claims";
import { groundReviews } from "@/lib/engine/critic";
import { answeredText, availabilityIssues, bookingTiming, formatAnswers, questionsFor, researchFrom, timingBlock, timingNote } from "@/lib/engine/owner";
import { fitScenes, reelProblem } from "@/lib/engine/reel";
import type { Body, Research } from "@/lib/engine/types";

const FACTS = "8 bedrooms for up to 23 guests. Infinity swimming pool. Meals are charged separately.";
const Q = "Plan your stay with no guesswork.";
const ground = (fix: string, facts = FACTS, asked: string[] = [], strict = false, own: string[] = []) => {
  const out = groundReviews([{ key: "item-4", fixes: fix ? [{ quote: Q, problem: "Weak", fix, kind: strict ? "truth" : "style" }] : [] }], own, facts, asked, (f) => f.kind !== "style");
  return { fixes: out.reviews[0].fixes.map((f) => f.fix), questions: out.questions };
};

describe("the critic and every other reviewer", () => {
  it("cannot ask for pricing transparency when no price was given, and asks the owner instead", () => {
    expect(ground("Change the hook to mention pricing transparency at Pine View Homestay for the New Year.")).toEqual({ fixes: [], questions: ["What are your prices, and what do they include?"] });
  });
  it("can ask for the price when the owner gave one", () => {
    expect(ground("Mention the price.", `${FACTS} ₹40,000 a night.`)).toEqual({ fixes: ["Mention the price."], questions: [] });
  });
  it("keeps the supported part of a fix and drops the rest", () => {
    const out = ground("Name the infinity pool in the hook. Add the early-bird discount.");
    expect(out.fixes).toEqual(["Name the infinity pool in the hook."]);
    expect(out.questions).toHaveLength(1);
  });
  it.each(["Remove the price claim.", "Cut the words about a discount."])("may ask to take an unsupported claim out: %s", (fix) => {
    expect(ground(fix).fixes).toEqual([fix]);
  });
  it.each(["Mention the sauna.", "Mention the sea view.", "Explain the refund policy.", "Say rooms are available."])("cannot ask for something missing: %s", (fix) => {
    const out = ground(fix);
    expect(out.fixes).toEqual([]);
    expect(out.questions).toHaveLength(1);
  });
  it("does not ask again about something the owner was already asked", () => {
    expect(ground("Mention pricing.", FACTS, ["What are the room rates per night?"]).questions).toEqual([]);
  });
  it("passes on a question the reviewer wrote itself", () => {
    expect(ground("", FACTS, [], false, ["Is breakfast included?"]).questions).toEqual(["Is breakfast included?"]);
  });
  it("still has a fact problem removed when the suggested replacement is not supported", () => {
    expect(ground("Replace it with the exact price.", FACTS, [], true).fixes).toEqual(["Remove these words, or say only what the business facts say."]);
  });
});

const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "H", caption: "A calm start.", hashtags: [], image_idea: "", scenes: [], ...over });
const quotes = (caption: string, facts: string) => ruleIssues(body({ caption }), facts, []).map((i) => i.quote);

describe("deadlines", () => {
  it("flags one the owner never gave, and accepts one they did", () => {
    expect(quotes("Send a WhatsApp message to book by 30 January 2027.", FACTS)).toHaveLength(1);
    expect(quotes("Offer ends before Sunday.", FACTS)).toHaveLength(1);
    expect(quotes("Book by 30 January 2027.", `${FACTS} Book by 30 January.`)).toEqual([]);
    expect(quotes("Stay by the river in January. Message us to book.", FACTS)).toEqual([]);
  });
});

describe("claims about prices", () => {
  it("flags wording such as clear pricing when there is no price to show", () => {
    expect(quotes("Clear pricing for your stay.", FACTS)).toEqual(["Clear pricing"]);
    expect(quotes("Affordable luxury.", FACTS)).toEqual(["Affordable"]);
    expect(quotes("Clear pricing for your stay.", `${FACTS} ₹40,000 a night`)).toEqual([]);
  });
});

const run = { post_from: "2026-12-29", post_until: "2026-12-31" };
const research = (stay_from: string, missing: string[] = []) => ({ missing, booking: { wants_bookings: true, stay_from } }) as unknown as Research;
const FREE = "Are rooms still free for stays from Thu, 31 Dec, 2026? Answer yes only if you have checked.";

describe("booking timing", () => {
  it("sets a last booking-post day two weeks before the stay when there is time", () => {
    const t = bookingTiming({ post_from: "2026-12-01", post_until: "2026-12-31" }, research("2026-12-31"), [], "2026-11-20")!;
    expect(t).toMatchObject({ late: false, bookBy: "2026-12-17" });
    expect(timingBlock(t)).toContain("on or before 2026-12-17");
    expect(questionsFor(run, research(""), [], "2026-12-22").map((q) => q.kind)).toEqual(["date"]);
  });
  it("tells the owner it is late and asks if rooms are free", () => {
    const t = bookingTiming(run, research("2026-12-31"), [], "2026-12-22")!;
    expect(t).toMatchObject({ late: true, roomsFree: false });
    expect(timingNote(t)).toMatch(/late/);
    expect(questionsFor(run, research("2026-12-31"), [], "2026-12-22")).toEqual([{ text: FREE, kind: "yesno" }]);
  });
  it("says so when only the posting window is late", () => {
    expect(timingNote(bookingTiming(run, research("2026-12-31"), [], "2026-12-10")!)).toMatch(/start a new run with earlier posting days/i);
  });
  it.each([["yes", true], ["no", false], ["", false]])("offers last-minute availability only after a yes (%s)", (answer, free) => {
    const notes = [formatAnswers([{ text: FREE, kind: "yesno" }], { [FREE]: answer })];
    const t = bookingTiming(run, research("2026-12-31"), notes, "2026-12-22")!;
    expect(t.roomsFree).toBe(free);
    expect(timingBlock(t).includes("last-minute availability the main")).toBe(free);
    const found = availabilityIssues(body({ caption: "Last-minute rooms available." }), t);
    expect(found.length > 0).toBe(!free);
  });
  it("uses the date the owner gave, then asks about free rooms", () => {
    const [q] = questionsFor(run, research(""), [], "2026-12-22");
    const notes = [formatAnswers([q], { [q.text]: "2026-12-31" })];
    expect(questionsFor(run, research(""), notes, "2026-12-22")).toEqual([{ text: FREE, kind: "yesno" }]);
  });
  it("leaves goals that are not about bookings alone, and copes with older runs", () => {
    expect(bookingTiming(run, { missing: [] } as unknown as Research, [], "2026-12-22")).toBeNull();
  });
});

describe("answers", () => {
  it("are gathered from every agent, without asking the same thing twice", () => {
    const step = (questions: string[], over = {}) => ({ stage: "discover" as const, status: "done" as const, output: { summary: "", points: [], questions, ...over } });
    expect(researchFrom([step(["What are your prices?"], { booking: { wants_bookings: true, stay_from: "" } }), step(["What is the room rate?", "Is there parking?"])])).toEqual({ missing: ["What are your prices?", "Is there parking?"], booking: { wants_bookings: true, stay_from: "" } });
    expect(researchFrom([])).toBeUndefined();
  });
  it("stay settled when skipped, and only real answers count as facts", () => {
    const r = research("2027-06-01", ["What are the room rates?", "Is there parking?"]);
    r.booking!.wants_bookings = false;
    const qs = questionsFor(run, r, [], "2026-12-22");
    expect(qs.map((q) => q.text)).toEqual(["What are the room rates?", "Is there parking?"]);
    const notes = [formatAnswers(qs, { "Is there parking?": "Yes,\n\nfor 10 cars" })];
    expect(questionsFor(run, r, notes, "2026-12-22")).toEqual([]);
    expect(answeredText(notes)).toBe("Is there parking? Yes, for 10 cars");
  });
});

describe("reels", () => {
  const scene = (seconds: number, voice = "Come in") => ({ seconds, shot: "s", voice, on_screen: "o" });
  const caption = "word ".repeat(45);
  it("needs four scenes and a full caption", () => {
    expect(reelProblem(body({ caption, scenes: [scene(5), scene(5)] }))).toMatch(/4 scenes/);
    expect(reelProblem(body({ caption: "", scenes: Array(4).fill(scene(5)) }))).toMatch(/caption/);
    expect(reelProblem(body({ caption, scenes: Array(4).fill(scene(5, "word ".repeat(30))) }))).toMatch(/30 seconds/);
    expect(reelProblem(body({ caption, scenes: Array(4).fill(scene(5)) }))).toBeNull();
  });
  it.each([[[1, 1, 1, 1]], [[20, 20, 5, 5]], [[5, 5, 5, 5]], [[0, -3, NaN, 2.5]]])("fits %s seconds into 15 to 30", (list) => {
    const out = fitScenes(list.map((s) => scene(s)));
    const total = out.reduce((n, s) => n + s.seconds, 0);
    expect(total).toBeGreaterThanOrEqual(15);
    expect(total).toBeLessThanOrEqual(30);
  });
  it("gives each voice line time to be spoken", () => {
    expect(fitScenes([scene(1, "one two three four five six seven eight nine ten"), scene(9), scene(9), scene(9)])[0].seconds).toBeGreaterThanOrEqual(4);
  });
});

describe("the benchmark", () => {
  it("rejects a run in which any step used another model", () => {
    const s = (step_key: string, model: string | null) => ({ step_key, model, status: "done" });
    expect(oneModel([s("a", "m"), s("b", "m")], "m")).toEqual([]);
    expect(oneModel([s("a", "m"), s("b", "n")], "m")).toEqual(["b used n"]);
    expect(oneModel([], "m")).toEqual(["no finished steps"]);
  });
});

describe("item ids", () => {
  it("accepts an id copied with its brackets, and still describes itself to the AI", () => {
    const time = { key: "[item-1]", date: "2027-10-25", time: "18:30", reason: "Evening." };
    expect(timesSchema.parse({ summary: "s", times: [time], replies: [], watch: "w" }).times[0].key).toBe("item-1");
    expect(JSON.stringify(z.toJSONSchema(timesSchema))).toContain("without the brackets");
  });
});
