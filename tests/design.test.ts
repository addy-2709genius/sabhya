import { describe, expect, it } from "vitest";
import { compose, crop, fitText, LAYOUTS, SIZES, type Design, type Layout, type Measure, type Ratio } from "@/lib/design";
import { contrast, MIN_CONTRAST, readable, toRgb } from "@/lib/design-colour";
import { firstDesign, rankPhotos, shortest } from "@/lib/first-design";

/** Wider than the real fonts, so a design that fits here fits in the browser too. */
const measure: Measure = (t, font, size) => t.length * size * (font === "head" ? 0.56 : 0.58);
const ID = "00000000-0000-4000-8000-000000000001";
const rows = [["Valley room", "₹4,200", "a night"], ["Garden room", "₹3,400", "a night for two guests"], ["Dinner thali", "₹450", "per person"], ["Extra bed", "₹800", "a night"]].map(([name, price, unit]) => ({ name, price, unit, section: "offerings" }));
const design = (over: Partial<Design> = {}): Design => ({
  layout: "photo", ratio: "4:5", photos: [ID], headline: "Start the New Year where the pine forest begins", line: "Four rooms, one long veranda and breakfast every morning.", cta: "Message us on WhatsApp",
  slides: ["The veranda faces the valley.", "Breakfast is included with every room.", "Free cancellation up to 7 days before check-in."], rows: ["Valley room"], colours: { main: "#7a3b2a", second: "#f1e9d8" }, focus: { x: 0.5, y: 0.5 }, ...over,
});
const brands = [{ name: "Pine Veranda", logo: null }, { name: "Pine Veranda", logo: { id: ID, ratio: 1 } }, { name: "P", logo: { id: ID, ratio: 4 } }];
const kinds = Object.keys(LAYOUTS) as Layout[], ratios = Object.keys(SIZES) as Ratio[];

describe("layouts", () => {
  it.each(kinds.flatMap((l) => ratios.map((r) => [l, r] as const)))("%s at %s keeps every word inside the page and off other words", (layout, ratio) => {
    for (const brand of brands) {
      const { pages, problems } = compose(design({ layout, ratio, rows: layout === "prices" ? rows.map((r) => r.name) : ["Valley room"] }), brand, rows, measure);
      expect(problems).toEqual([]);
      expect(pages).toHaveLength(layout === "carousel" ? 4 : 1);
      for (const p of pages) {
        const texts = p.ops.filter((o) => o.k === "text");
        for (const o of p.ops) expect(o.x >= 0 && o.y >= 0 && o.x + o.w <= p.w + 0.5 && o.y + o.h <= p.h + 0.5, JSON.stringify(o)).toBe(true);
        for (const t of texts) {
          for (const l of t.lines) expect(measure(l, t.font, t.size, t.weight)).toBeLessThanOrEqual(t.w + 1);
          expect(t.lines.length * t.size * t.leading).toBeLessThanOrEqual(t.h + 1);
          for (const u of texts) if (u !== t) expect(t.x + t.w <= u.x + 1 || u.x + u.w <= t.x + 1 || t.y + t.h <= u.y + 1 || u.y + u.h <= t.y + 1, `${t.lines} over ${u.lines}`).toBe(true);
        }
        if (ratio === "9:16") for (const t of texts) expect(t.y >= 170 && t.y + t.h <= 1600, `${t.lines}`).toBe(true);
      }
    }
  });
  it("never puts a button over the edge of the photo, or splits a price from its sign", () => {
    const { pages } = compose(design({ layout: "split", ratio: "1:1", cta: "WhatsApp message to the number on our profile" }), brands[1], rows, measure);
    const photo = pages[0].ops.find((o) => o.k === "photo")!;
    for (const o of pages[0].ops) if (o.k === "text" || (o.k === "fill" && o.radius)) expect(o.x + o.w).toBeLessThanOrEqual(photo.x);
    for (let w = 100; w < 400; w += 20) for (const l of fitText("A room is Rs. 4,200 or ₹ 3,400 a night", { w, h: 999 }, { font: "body", max: 20, min: 20 }, measure).lines) expect(l).not.toMatch(/(?:Rs\.|₹)$/);
  });
  it("keeps text readable with any two brand colours, even on a white photo", () => {
    for (const main of ["#ffffff", "#000000", "#ffe600", "#7a3b2a", "#808080", "#00c2ff"])
      for (const second of ["#ffffff", "#f1e9d8", "#111111", "#808080", "#ff0055"])
        for (const layout of kinds) {
          const { pages } = compose(design({ layout, colours: { main, second } }), brands[0], rows, measure);
          for (const o of pages.flatMap((p) => p.ops)) if (o.k === "text") expect(contrast(toRgb(o.colour), toRgb(o.on)), `${main} ${second} ${layout}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
        }
    expect(readable("#ffffff", "#ffe600")).toBe("#1a1c19");
  });
  it("says so when words do not fit, and never cuts them", () => {
    const long = design({ headline: "Extraordinarily long headline ".repeat(4).trim(), line: "word ".repeat(32).trim(), ratio: "1:1", layout: "offer" });
    const out = compose(long, brands[0], rows, measure);
    expect(out.problems.some((p) => /too long/.test(p))).toBe(true);
    expect(out.pages[0].ops.flatMap((o) => (o.k === "text" ? o.lines : [])).join(" ")).toContain(long.headline);
    expect(fitText("Donaudampfschifffahrtsgesellschaft", { w: 100, h: 100 }, { font: "head", max: 60, min: 40 }, measure).ok).toBe(false);
  });
  it("prints only prices that are confirmed now", () => {
    const texts = (d: Design, r = rows) => compose(d, brands[0], r, measure);
    expect(JSON.stringify(texts(design({ layout: "offer" })).pages)).toContain("₹4,200");
    expect(texts(design({ layout: "offer" }), []).problems).toContain("“Valley room” is no longer a confirmed price. Choose another.");
    expect(texts(design({ layout: "prices", rows: [] })).problems).toContain("Choose at least one confirmed price for this layout.");
  });
  it("asks for a photo or a headline when one is missing", () => {
    expect(compose(design({ photos: [], headline: " " }), brands[0], rows, measure).problems).toEqual(["Write a headline.", "Choose a photo."]);
  });
  it("crops a photo without stretching it", () => {
    const c = crop({ w: 1600, h: 2000 }, { w: 1080, h: 1080 }, { x: 0.5, y: 1 });
    expect(c).toEqual({ x: 0, y: 400, w: 1600, h: 1600 });
  });
});

describe("the first design of a draft", () => {
  const photo = (id: string, label: string, album = "outside") => ({ id, label, album: album as "outside", favourite: false });
  const photos = [photo("a", "Forest trail near the gate"), photo("b", "Parathas for breakfast", "food"), photo("c", "The veranda with two chairs"), photo("logo", "breakfast veranda trail", "logo")];
  const body = { title: "T", hook: "Slow breakfasts for New Year", caption: "Parathas and tea on the veranda. Message us.", hashtags: [], image_idea: "A plate of parathas", scenes: [], slides: [] };
  const o = { photos, rows, contact: "WhatsApp message to the number on our profile", colours: { main: "#7a3b2a", second: "#f1e9d8" } };
  it("matches photos to words, prefers ones not used yet, and never picks the logo", () => {
    expect(rankPhotos("parathas for breakfast", photos)[0].id).toBe("b");
    expect(rankPhotos("breakfast", photos, ["b"])[0].id).toBe("a");
    expect(rankPhotos("x", photos).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });
  it("chooses a layout from what the draft says", () => {
    const of = (caption: string, position = 0) => firstDesign({ format: "post", position, body: { ...body, caption } }, o).layout;
    expect([of("Tea."), of("Tea.", 1), of("The Valley room is ₹4,200 a night."), of("Our tariff for January.")]).toEqual(["photo", "split", "offer", "prices"]);
  });
  it("gives each carousel page its own photo", () => {
    const d = firstDesign({ format: "carousel", position: 0, body: { ...body, slides: ["Cover", "Walk the forest trail", "Eat parathas", "Sit on the veranda"] } }, o);
    expect(d.slides).toEqual(["Walk the forest trail", "Eat parathas", "Sit on the veranda"]);
    expect(d.photos).toHaveLength(4);
    expect(d.photos.slice(1)).toEqual(["a", "b", "c"]);
  });
  it("never shortens a sentence in the middle", () => {
    expect(shortest("One two. Three four five.", 10)).toBe("One two.");
    expect(shortest("Averyveryverylongword", 5)).toBe("");
  });
});
