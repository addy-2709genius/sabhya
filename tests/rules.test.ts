import { describe, expect, it } from "vitest";
import { oneModel } from "@/lib/benchmark";
import { ruleIssues } from "@/lib/engine/claims";
import { groundReviews } from "@/lib/engine/critic";
import { answeredText, availabilityIssues, bookingTiming, formatAnswers, questionsFor, timingBlock, timingNote } from "@/lib/engine/owner";
import { fitScenes, reelProblem } from "@/lib/engine/reel";
import type { Body, Research } from "@/lib/engine/types";

const FACTS = "8 bedrooms for up to 23 guests. Infinity swimming pool. Meals are charged separately.";
const review = (fix: string, over = {}) => ({ key: "item-4", verdict: "revise" as const, weakest_line: "Plan your stay with no guesswork.", fix, question: "", ...over });

describe("the critic", () => {
  it("cannot ask for pricing transparency when no price was given, and asks the owner instead", () => {
    const out = groundReviews([review("Change the hook to mention pricing transparency at The Mansion Kasauli for the New Year.")], FACTS, []);
    expect(out.reviews[0]).toMatchObject({ verdict: "pass", fix: "" });
    expect(out.questions).toEqual(["What are your prices, and what do they include?"]);
  });
  it("can ask for the price when the owner gave one", () => {
    const out = groundReviews([review("Mention the price.")], `${FACTS} ₹40,000 a night.`, []);
    expect(out.reviews[0].verdict).toBe("revise");
    expect(out.questions).toEqual([]);
  });
  it("keeps the supported part of a fix and drops the rest", () => {
    const out = groundReviews([review("Name the infinity pool in the hook. Add the early-bird discount.")], FACTS, []);
    expect(out.reviews[0]).toMatchObject({ verdict: "revise", fix: "Name the infinity pool in the hook." });
    expect(out.questions).toHaveLength(1);
  });
  it.each(["Remove the price claim.", "Cut the words about a discount."])("may ask to take an unsupported claim out: %s", (fix) => {
    expect(groundReviews([review(fix)], FACTS, []).reviews[0].fix).toBe(fix);
  });
  it.each(["Mention the sauna.", "Mention the sea view.", "Explain the refund policy.", "Say rooms are available."])("cannot ask for something missing: %s", (fix) => {
    const out = groundReviews([review(fix)], FACTS, []);
    expect(out.reviews[0].verdict).toBe("pass");
    expect(out.questions).toHaveLength(1);
  });
  it("does not ask again about something the owner was already asked", () => {
    expect(groundReviews([review("Mention pricing.")], FACTS, ["What are the room rates per night?"]).questions).toEqual([]);
  });
  it("passes on a question the critic wrote itself", () => {
    const out = groundReviews([review("", { question: "Is breakfast included?" })], FACTS, []);
    expect(out).toMatchObject({ reviews: [{ verdict: "pass" }], questions: ["Is breakfast included?"] });
  });
});

const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "H", caption: "A calm start.", hashtags: [], image_idea: "", scenes: [], ...over });
const quotes = (caption: string, facts: string) => ruleIssues(body({ caption }), facts, []).map((i) => i.quote);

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
  const caption = "word ".repeat(30);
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
