import { describe, expect, it } from "vitest";
import { reelEnd, reelOverlay, type Measure } from "@/lib/design";
import { contrast, toRgb } from "@/lib/design-colour";
import type { Body } from "@/lib/engine/types";
import { END, firstReel, fitReel, layersAt, moveCrop, MOVES, readPlan, reelPlanProblem, reelProblems, reelSchema, reelSeconds, type Move, type Reel } from "@/lib/reel";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const names = ["Forest trail near the gate", "Parathas for breakfast", "The veranda with two chairs", "Valley room with the bed", "Bonfire at night", "The lawn"];
const photos = names.map((label, i) => ({ id: id(i), label, album: "outside" as const, favourite: false }));
const colours = { main: "#7a3b2a", second: "#f1e9d8" };
const scene = (over = {}) => ({ seconds: 5, shot: "", voice: "", on_screen: "", ...over });
const body = (scenes = [scene({ shot: "The veranda chairs", on_screen: "New Year at Pine Veranda" }), scene({ shot: "The bed in the valley room", on_screen: "Valley room" }), scene({ shot: "Parathas", on_screen: "Breakfast included" }), scene({ on_screen: "Message us" }), scene()]): Body => ({ title: "T", hook: "New Year in the hills", caption: "C", hashtags: [], image_idea: "", scenes });
const reel = (seconds: number[]): Reel => ({ scenes: seconds.map((s, i) => ({ photo: id(i), text: "", seconds: s, move: "in" as Move })), cta: "Message us", colours });
const measure: Measure = (t, font, size) => t.length * size * (font === "head" ? 0.56 : 0.58);
const run = { goal: "Plan New Year for my homestay", direction: null, brand_snapshot: { name: "Pine Veranda", industry_slug: "hospitality", location: "Kasauli", facts: "Valley room: ₹4,200 a night", contact: "WhatsApp", voice: "" } };

describe("reels", () => {
  it("makes one from the draft's script and matching photos, without AI", () => {
    const r = firstReel(body(), photos, "WhatsApp message to the number on our profile", colours);
    expect(reelSchema.safeParse(r).success).toBe(true);
    expect(r.scenes.slice(0, 3).map((s) => names[Number(s.photo.at(-1))])).toEqual([names[2], names[3], names[1]]);
    expect(new Set(r.scenes.map((s) => s.photo)).size).toBe(5);
    expect(reelProblems(r)).toEqual([]);
  });
  it("says so when there are fewer than four photos", () => {
    expect(reelProblems(firstReel(body(), photos.slice(0, 2), "", colours))[0]).toBe("Choose at least 4 photos.");
  });
  it("keeps every reel between 15 and 30 seconds", () => {
    for (const s of [[1, 1, 1, 1], [9, 9, 9, 9, 9, 9, 9, 9], [2, 2, 2, 2], [NaN, 4, 4, 4], [5, 5, 5, 5, 5]]) {
      const t = reelSeconds(fitReel(reel(s)));
      expect(t >= 15 && t <= 30, `${s} gave ${t}`).toBe(true);
    }
  });
  it("fades between photos, never shows two texts, and ends on the closing card", () => {
    const r = reel([4, 4, 4, 4]);
    for (let t = 0; t < reelSeconds(r); t += 1 / 30) {
      const on = layersAt(r, t);
      expect(on.length, `at ${t}`).toBeGreaterThan(0);
      expect(on.filter((l) => l.text > 0 && l.scene < 4).length).toBeLessThanOrEqual(1);
      expect(on[0].alpha === 1 || on.length > 1).toBe(true);
    }
    expect(layersAt(r, 16 + END - 0.01)).toMatchObject([{ scene: 4, alpha: 1 }]);
  });
  it("only crops inside the photo, with the right shape, and moves gently", () => {
    for (const photo of [{ w: 1600, h: 2000 }, { w: 2400, h: 1350 }, { w: 1080, h: 1920 }, { w: 700, h: 2400 }])
      for (const move of Object.keys(MOVES) as Move[]) {
        const all = Array.from({ length: 21 }, (_, i) => moveCrop(photo, { w: 1080, h: 1920 }, move, i / 20));
        for (const c of all) {
          expect(c.x >= -0.01 && c.y >= -0.01 && c.x + c.w <= photo.w + 0.01 && c.y + c.h <= photo.h + 0.01, `${move} ${JSON.stringify(c)}`).toBe(true);
          expect(c.w / c.h).toBeCloseTo(1080 / 1920, 5);
        }
        expect(all[0]).not.toEqual(all[20]);
        expect(Math.abs(all[0].x - all[20].x) / all[0].w).toBeLessThan(0.2);
      }
  });
  it("keeps words readable, and says when they do not fit", () => {
    const brand = { name: "Pine Veranda", logo: { id: id(9), ratio: 2 } };
    for (const c of [colours, { main: "#ffffff", second: "#eeeeee" }, { main: "#808080", second: "#808080" }])
      for (const { page, problems } of [reelOverlay("New Year at Pine Veranda, slowly", brand, measure), reelEnd("WhatsApp message to the number on our profile", c, brand, measure)]) {
        expect(problems).toEqual([]);
        for (const o of page.ops) if (o.k === "text") expect(contrast(toRgb(o.colour), toRgb(o.on))).toBeGreaterThanOrEqual(4.5);
        for (const o of page.ops) expect(o.x >= 0 && o.y >= 0 && o.x + o.w <= 1080 && o.y + o.h <= 1920).toBe(true);
      }
    expect(reelOverlay("Extraordinarily ".repeat(12), brand, measure).problems[0]).toMatch(/too long/);
  });
  it("refuses an AI plan with a wrong photo, an invented price, or no sign of the goal", () => {
    const plan = (over: object = {}, n = 4) => ({ scenes: Array.from({ length: n }, (_, i) => ({ photo_number: i + 1, text: i ? "Slow mornings" : "New Year in the hills", seconds: 4, ...(i === 1 && over) })), cta: "Message us on WhatsApp" });
    const check = (p: ReturnType<typeof plan>) => reelPlanProblem(p, run, 6, ["best"]);
    expect(check(plan())).toBeNull();
    expect(check(plan({ text: "₹4,200 a night" }))).toBeNull();
    expect(check(plan({ text: "Only ₹999" }))).toMatch(/₹999/);
    expect(check(plan({ photo_number: 9 }))).toMatch(/not in the list/);
    expect(check(plan({ photo_number: 1 }))).toMatch(/twice/);
    expect(check(plan({}, 3))).toMatch(/3 scenes/);
    expect(check({ ...plan(), scenes: plan().scenes.map((s) => ({ ...s, text: "Hello" })) })).toMatch(/New Year/);
    expect(readPlan(plan(), photos, colours).scenes.map((s) => s.photo)).toEqual([0, 1, 2, 3].map(id));
  });
});
