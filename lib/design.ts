import { z } from "zod";
import { contrast, MIN_CONTRAST, mix, readable, toRgb } from "./design-colour";

/**
 * Lays out a post as a list of things to draw. No browser, database or AI here, so every rule can be tested.
 * The photo is only cropped. Text sits on a solid colour or on a shade dark enough for a white photo.
 */

export const SIZES = { "1:1": [1080, 1080], "4:5": [1080, 1350], "9:16": [1080, 1920] } as const;
export type Ratio = keyof typeof SIZES;
export const LAYOUTS = { photo: "Full photo", split: "Split", offer: "Offer card", prices: "Price list", carousel: "Carousel" } as const;
export type Layout = keyof typeof LAYOUTS;

const colour = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour.");
const words = (max: number, what: string) => z.string().trim().max(max, `Keep the ${what} under ${max} characters.`);
export const designSchema = z.object({
  layout: z.enum(Object.keys(LAYOUTS) as [Layout, ...Layout[]]),
  ratio: z.enum(Object.keys(SIZES) as [Ratio, ...Ratio[]]),
  photos: z.array(z.uuid()).max(10),
  headline: words(120, "headline"),
  line: words(160, "second line"),
  cta: words(60, "call to action"),
  /** Texts for the pages after a carousel's cover. */
  slides: z.array(words(220, "page text")).max(9, "Use 10 pages or fewer."),
  /** Names of confirmed prices. The price itself is looked up each time, so an old one is never printed. */
  rows: z.array(z.string().max(100)).max(8, "Show 8 prices or fewer."),
  colours: z.object({ main: colour, second: colour }),
  /** Which part of the photo to keep when it is cropped, from 0 to 1. */
  focus: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
});
export type Design = z.infer<typeof designSchema>;
export type PriceRow = { name: string; price: string; unit: string; section: string };

type Box = { x: number; y: number; w: number; h: number };
export type Font = "head" | "body";
export type Op =
  | ({ k: "photo"; id: string; radius?: number } & Box)
  | ({ k: "fill"; colour: string; radius?: number } & Box)
  | ({ k: "shade"; colour: string; solidFrom: number; alpha: number } & Box)
  | ({ k: "logo" } & Box)
  | ({ k: "text"; lines: string[]; size: number; leading: number; font: Font; weight: number; colour: string; align: "left" | "right" | "center"; on: string } & Box);
export type Page = { w: number; h: number; ops: Op[] };
export type Measure = (text: string, font: Font, size: number, weight: number) => number;
export type Brand = { name: string; logo: { id: string; ratio: number } | null };

/** The largest size at which the words fit the box, wrapped between words. `ok` is false if even the smallest does not fit. */
export function fitText(text: string, box: { w: number; h: number }, o: { font: Font; weight?: number; max: number; min: number; leading?: number; lines?: number }, measure: Measure) {
  const { font, weight = font === "head" ? 400 : 500, max, min, leading = font === "head" ? 1.1 : 1.35 } = o;
  // A currency sign stays with its number.
  const tokens = text.trim().replace(/(₹|\bRs\.?)\s+(?=\d)/gi, "$1\u00a0").split(/[ \t\r\n]+/).filter(Boolean);
  const wrap = (size: number, width: number) => {
    const lines: string[] = [];
    for (const t of tokens) {
      const joined = lines.length ? `${lines.at(-1)} ${t}` : t;
      if (lines.length && measure(joined, font, size, weight) <= width) lines[lines.length - 1] = joined;
      else lines.push(t);
    }
    return lines;
  };
  const fits = (lines: string[], size: number, width: number) => lines.every((l) => measure(l, font, size, weight) <= width) && lines.length <= (o.lines ?? 99) && lines.length * size * leading <= box.h;
  let size = max;
  while (size > min && !fits(wrap(size, box.w), size, box.w)) size -= 2;
  let lines = wrap(size, box.w);
  const ok = fits(lines, size, box.w);
  // Even line lengths look better than one short last line.
  if (ok && lines.length > 1) {
    let lo = box.w * 0.5, hi = box.w;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      const tried = wrap(size, mid);
      if (tried.length === lines.length && fits(tried, size, mid)) hi = mid;
      else lo = mid;
    }
    lines = wrap(size, hi);
  }
  return { size, lines, leading, font, weight, height: lines.length * size * leading, ok };
}

class Sheet {
  ops: Op[] = [];
  w: number;
  h: number;
  pad = 76;
  top: number;
  bottom: number;
  constructor(ratio: Ratio, public problems: Set<string>, public measure: Measure, public brand: Brand) {
    [this.w, this.h] = SIZES[ratio];
    // Instagram covers the top and bottom of a tall post with its own buttons.
    this.top = ratio === "9:16" ? 230 : this.pad;
    this.bottom = ratio === "9:16" ? this.h - 330 : this.h - this.pad;
  }
  photo(id: string | undefined, box: Box, radius?: number) {
    if (id) this.ops.push({ k: "photo", id, radius, ...box });
    else {
      this.ops.push({ k: "fill", colour: "#cfcfc6", radius, ...box });
      this.problems.add("Choose a photo.");
    }
  }
  fill(colour: string, box: Box, radius?: number) {
    this.ops.push({ k: "fill", colour, radius, ...box });
  }
  size(text: string, box: { w: number; h: number }, o: Parameters<typeof fitText>[2], what: string) {
    const f = fitText(text, box, o, this.measure);
    if (!f.ok) this.problems.add(`The ${what} is too long for this layout. Shorten it.`);
    return f;
  }
  text(f: ReturnType<typeof fitText>, at: { x: number; y: number; w: number }, colour: string, on: string, align: "left" | "right" | "center" = "left") {
    if (!f.lines.length) return;
    if (contrast(toRgb(colour), toRgb(on)) < MIN_CONTRAST) this.problems.add("These colours are too close to read. Choose others.");
    this.ops.push({ k: "text", lines: f.lines, size: f.size, leading: f.leading, font: f.font, weight: f.weight, colour, on, align, ...at, h: f.height });
  }
  /** The logo on a white plate, so it can be seen on any photo. Without a logo, the name takes its place. */
  mark(x: number, y: number) {
    const { logo, name } = this.brand;
    if (logo) {
      const h = Math.min(104, 230 / logo.ratio), w = h * logo.ratio;
      this.fill("#ffffff", { x, y, w: w + 32, h: h + 32 }, 18);
      this.ops.push({ k: "logo", x: x + 16, y: y + 16, w, h });
    } else {
      const f = this.size(name, { w: 420, h: 48 }, { font: "head", max: 36, min: 20, lines: 1 }, "business name");
      const w = Math.max(...f.lines.map((l) => this.measure(l, "head", f.size, 400)));
      this.fill("#ffffff", { x, y, w: w + 44, h: f.height + 28 }, 14);
      this.text(f, { x: x + 22, y: y + 14, w }, "#1a1c19", "#ffffff");
    }
  }
  button(text: string, back: string, ink?: string, room = this.w - this.pad * 2) {
    const f = this.size(text, { w: room - 72, h: 90 }, { font: "body", weight: 600, max: 34, min: 26, lines: 2, leading: 1.25 }, "call to action");
    const h = f.lines.length > 1 ? f.height + 40 : 80;
    const w = Math.max(0, ...f.lines.map((l) => this.measure(l, "body", f.size, 600))) + 72;
    return {
      h: text.trim() ? h : 0,
      put: (x: number, y: number) => {
        if (!text.trim()) return;
        this.fill(back, { x, y, w, h }, 40);
        this.text(f, { x: x + 36, y: y + (h - f.height) / 2, w: w - 72 }, readable(back, ink), back);
      },
    };
  }
  /** Headline, second line and button as one block. Returns its height and a function that draws it. */
  block(d: { headline: string; line: string; cta: string }, room: { w: number; h: number }, max: number) {
    const cta = this.button(d.cta, "#ffffff", undefined, room.w).h;
    const spare = room.h - (cta ? cta + 40 : 0);
    const line = d.line.trim() ? this.size(d.line, { w: room.w, h: Math.max(44, spare * 0.42) }, { font: "body", max: 38, min: 26 }, "second line") : null;
    const head = this.size(d.headline, { w: room.w, h: Math.max(48, spare - (line ? line.height + 24 : 0)) }, { font: "head", max, min: 40 }, "headline");
    const h = head.height + (line ? line.height + 24 : 0) + (cta ? cta + 40 : 0);
    return {
      h,
      put: (x: number, y: number, ink: string, on: string, back: string, backInk?: string) => {
        this.text(head, { x, y, w: room.w }, ink, on);
        if (line) this.text(line, { x, y: y + head.height + 24, w: room.w }, ink, on);
        this.button(d.cta, back, backInk, room.w).put(x, y + h - cta);
      },
    };
  }
}

/** A neutral shade, so the photo keeps its own colours. White text on it passes the contrast rule even over a pure white photo. */
export const SHADE = { colour: "#0e100d", alpha: 0.64 };

function fullPhoto(s: Sheet, id: string | undefined, d: { headline: string; line: string; cta: string }, main: string, second: string) {
  s.photo(id, { x: 0, y: 0, w: s.w, h: s.h });
  const b = s.block(d, { w: s.w - s.pad * 2, h: (s.bottom - s.top) * 0.42 }, 84);
  const y = s.bottom - b.h;
  const start = Math.max(0, y - 260);
  s.ops.push({ k: "shade", x: 0, y: start, w: s.w, h: s.h - start, ...SHADE, solidFrom: (y - 36 - start) / (s.h - start) });
  b.put(s.pad, y, "#ffffff", mix("#ffffff", SHADE.colour, SHADE.alpha), second, main);
  s.mark(s.pad, s.top - (s.top > 100 ? 0 : 12));
}

function split(s: Sheet, id: string | undefined, d: { headline: string; line: string; cta: string }, main: string, second: string, flip = false) {
  const [back, front] = flip ? [main, second] : [second, main];
  const ink = readable(back, front);
  s.fill(back, { x: 0, y: 0, w: s.w, h: s.h });
  if (s.h === s.w) {
    const half = s.w * 0.48;
    s.photo(id, { x: s.w - half, y: 0, w: half, h: s.h });
    const room = { w: s.w - half - s.pad - 48, h: s.h - s.pad * 2 - 190 };
    const b = s.block(d, room, 80);
    b.put(s.pad, s.h - s.pad - b.h, ink, back, front, back);
    s.mark(s.pad, s.pad - 12);
  } else {
    const cut = Math.round(s.h * 0.55);
    s.photo(id, { x: 0, y: 0, w: s.w, h: cut });
    const b = s.block(d, { w: s.w - s.pad * 2, h: s.bottom - cut - 60 }, 92);
    b.put(s.pad, cut + 60 + Math.max(0, (s.bottom - cut - 60 - b.h) / 2), ink, back, front, back);
    s.mark(s.pad, s.top - (s.top > 100 ? 0 : 12));
  }
}

function offer(s: Sheet, id: string | undefined, d: Design, row: PriceRow | undefined, main: string, second: string) {
  const ink = readable(main, second);
  const wide = s.w - s.pad * 2;
  s.fill(main, { x: 0, y: 0, w: s.w, h: s.h });
  const square = s.h === s.w;
  const y0 = s.top > 100 ? s.top - 60 : s.pad;
  const photo = { x: s.pad, y: y0, w: wide, h: Math.round((s.bottom - y0) * (square ? 0.4 : 0.46)) };
  s.photo(id, photo, 28);
  s.mark(photo.x + 24, photo.y + 24);
  let y = photo.y + photo.h + (square ? 34 : 52);
  if (!row) {
    s.problems.add("Choose a confirmed price for this layout.");
    return;
  }
  const button = s.button(d.cta, second, main);
  const end = s.bottom - (button.h ? button.h + 28 : 0);
  const price = s.size(row.price, { w: wide * 0.5, h: 160 }, { font: "head", max: square ? 112 : 136, min: 60, lines: 1, leading: 1.05 }, "price");
  const unit = s.size(row.unit || " ", { w: wide * 0.5, h: 84 }, { font: "body", max: 32, min: 22, leading: 1.25, lines: 2 }, "price unit");
  const name = s.size(row.name, { w: wide * 0.46, h: price.height + unit.height }, { font: "body", weight: 600, max: 46, min: 26, leading: 1.2, lines: 4 }, "name of the offer");
  const rowH = Math.max(price.height + unit.height, name.height) + 34;
  const head = s.size(d.headline, { w: wide, h: Math.max(44, (end - y - rowH) * (d.line ? 0.66 : 1)) }, { font: "head", max: square ? 60 : 78, min: 36 }, "headline");
  const line = d.line.trim() ? s.size(d.line, { w: wide, h: Math.max(34, end - y - rowH - head.height - 14) }, { font: "body", max: 34, min: 24 }, "second line") : null;
  s.text(head, { x: s.pad, y, w: wide }, ink, main);
  y += head.height + 14;
  if (line) s.text(line, { x: s.pad, y, w: wide }, ink, main);
  y += (line?.height ?? 0) + 14;
  const rowY = Math.max(y, end - rowH);
  s.fill(mix(main, ink, 0.45), { x: s.pad, y: rowY, w: wide, h: 2 });
  s.text(name, { x: s.pad, y: rowY + 26, w: wide * 0.46 }, ink, main);
  s.text(price, { x: s.pad + wide * 0.5, y: rowY + 14, w: wide * 0.5 }, ink, main, "right");
  if (row.unit) s.text(unit, { x: s.pad + wide * 0.5, y: rowY + 14 + price.height, w: wide * 0.5 }, ink, main, "right");
  button.put(s.pad, s.bottom - button.h);
}

function prices(s: Sheet, id: string | undefined, d: Design, rows: PriceRow[], main: string, second: string) {
  const ink = readable(second, main);
  const wide = s.w - s.pad * 2;
  s.fill(second, { x: 0, y: 0, w: s.w, h: s.h });
  const cut = Math.round(s.h * (s.h === s.w ? 0.27 : s.h > 1500 ? 0.34 : 0.32));
  s.photo(id, { x: 0, y: 0, w: s.w, h: cut });
  s.mark(s.pad, s.top > 100 ? s.top : 40);
  if (!rows.length) {
    s.problems.add("Choose at least one confirmed price for this layout.");
    return;
  }
  const button = s.button(d.cta, main, second);
  const end = s.bottom - (button.h ? button.h + 30 : 0);
  const head = s.size(d.headline, { w: wide, h: (end - cut) * 0.26 }, { font: "head", max: 76, min: 36 }, "headline");
  let y = cut + 48;
  s.text(head, { x: s.pad, y, w: wide }, ink, second);
  y += head.height + 26;
  const each = Math.min(132, (end - y) / rows.length);
  if (each < 58) s.problems.add("There are too many prices for this size. Show fewer, or use a taller size.");
  for (const r of rows) {
    s.fill(mix(second, ink, 0.3), { x: s.pad, y, w: wide, h: 2 });
    const price = s.size(r.price, { w: wide * 0.34, h: each - 10 }, { font: "head", max: Math.min(58, each * 0.62), min: 26, lines: 1 }, "price");
    const unit = r.unit && each >= 84 ? s.size(r.unit, { w: wide * 0.6, h: each * 0.36 }, { font: "body", weight: 400, max: 28, min: 18, lines: 1, leading: 1.25 }, `unit of ${r.name}`) : null;
    // A unit that has no line of its own goes next to the name, so a price is never shown without it.
    const name = s.size(unit || !r.unit ? r.name : `${r.name}, ${r.unit}`, { w: wide * 0.62, h: each - 12 - (unit?.height ?? 0) }, { font: "body", weight: 600, max: 40, min: 22, lines: 2, leading: 1.2 }, `name ${r.name}`);
    const block = name.height + (unit?.height ?? 0);
    s.text(name, { x: s.pad, y: y + (each - block) / 2, w: wide * 0.62 }, ink, second);
    if (unit) s.text(unit, { x: s.pad, y: y + (each - block) / 2 + name.height, w: wide * 0.62 }, ink, second);
    s.text(price, { x: s.pad + wide * 0.66, y: y + (each - price.height) / 2, w: wide * 0.34 }, ink, second, "right");
    y += each;
  }
  button.put(s.pad, s.bottom - button.h);
}

/** Every page of a design, and what must be fixed before it can be downloaded. */
export function compose(d: Design, brand: Brand, allRows: PriceRow[], measure: Measure): { pages: Page[]; problems: string[] } {
  const problems = new Set<string>();
  const { main, second } = d.colours;
  const sheet = () => new Sheet(d.ratio, problems, measure, brand);
  const rows = d.rows.flatMap((n) => {
    const r = allRows.find((x) => x.name === n);
    if (!r && (d.layout === "offer" || d.layout === "prices")) problems.add(`“${n}” is no longer a confirmed price. Choose another.`);
    return r ?? [];
  });
  if (!d.headline.trim()) problems.add("Write a headline.");
  const s = sheet();
  let sheets = [s];
  if (d.layout === "photo") fullPhoto(s, d.photos[0], d, main, second);
  if (d.layout === "split") split(s, d.photos[0], d, main, second);
  if (d.layout === "offer") offer(s, d.photos[0], d, rows[0], main, second);
  if (d.layout === "prices") prices(s, d.photos[0], d, rows, main, second);
  if (d.layout === "carousel") {
    const slides = d.slides.filter((t) => t.trim());
    if (!slides.length) problems.add("Write the text of at least one page after the cover.");
    fullPhoto(s, d.photos[0], { ...d, cta: "" }, main, second);
    sheets = [s, ...slides.map((text, i) => {
      const p = sheet();
      const last = i === slides.length - 1;
      split(p, d.photos.length ? d.photos[(i + 1) % d.photos.length] : undefined, { headline: text, line: "", cta: last ? d.cta : "" }, main, second, i % 2 === 1);
      return p;
    })];
  }
  return { pages: sheets.map((p) => ({ w: p.w, h: p.h, ops: p.ops })), problems: [...problems] };
}

/** The part of a photo to draw so it fills a box without being stretched. */
export function crop(photo: { w: number; h: number }, box: { w: number; h: number }, focus: { x: number; y: number }) {
  const scale = Math.max(box.w / photo.w, box.h / photo.h);
  const w = box.w / scale, h = box.h / scale;
  return { x: (photo.w - w) * focus.x, y: (photo.h - h) * focus.y, w, h };
}

/** What lies over a reel's photo: the logo, and the scene's words on a shade. */
export function reelOverlay(text: string, brand: Brand, measure: Measure): { page: Page; problems: string[] } {
  const problems = new Set<string>();
  const s = new Sheet("9:16", problems, measure, brand);
  if (text.trim()) {
    const f = s.size(text, { w: s.w - s.pad * 2, h: 420 }, { font: "head", max: 96, min: 56, lines: 4 }, "text of a scene");
    const y = s.bottom - f.height, start = y - 260;
    s.ops.push({ k: "shade", x: 0, y: start, w: s.w, h: s.h - start, ...SHADE, solidFrom: (y - 36 - start) / (s.h - start) });
    s.text(f, { x: s.pad, y, w: s.w - s.pad * 2 }, "#ffffff", mix("#ffffff", SHADE.colour, SHADE.alpha));
  }
  s.mark(s.pad, s.top);
  return { page: { w: s.w, h: s.h, ops: s.ops }, problems: [...problems] };
}

/** The last seconds of a reel: who it is from and what to do next. */
export function reelEnd(cta: string, colours: Design["colours"], brand: Brand, measure: Measure): { page: Page; problems: string[] } {
  const problems = new Set<string>();
  const s = new Sheet("9:16", problems, measure, brand);
  const { main, second } = colours;
  s.fill(main, { x: 0, y: 0, w: s.w, h: s.h });
  const wide = s.w - s.pad * 2;
  const name = s.size(brand.name, { w: wide, h: 300 }, { font: "head", max: 120, min: 56, lines: 3 }, "business name");
  const ask = s.size(cta, { w: wide - 100, h: 260 }, { font: "body", weight: 600, max: 50, min: 34, lines: 3, leading: 1.3 }, "call to action");
  let y = 560;
  if (brand.logo) {
    const h = Math.min(240, 460 / brand.logo.ratio), w = h * brand.logo.ratio;
    s.fill("#ffffff", { x: (s.w - w) / 2 - 36, y, w: w + 72, h: h + 72 }, 36);
    s.ops.push({ k: "logo", x: (s.w - w) / 2, y: y + 36, w, h });
    y += h + 72 + 56;
  }
  s.text(name, { x: s.pad, y, w: wide }, readable(main, second), main, "center");
  y += name.height + 56;
  if (cta.trim()) {
    const w = Math.max(...ask.lines.map((l) => measure(l, "body", ask.size, 600))) + 100;
    s.fill(second, { x: (s.w - w) / 2, y, w, h: ask.height + 52 }, 48);
    s.text(ask, { x: (s.w - w) / 2 + 50, y: y + 26, w: w - 100 }, readable(second, main), second, "center");
  } else problems.add("Write a call to action for the end.");
  return { page: { w: s.w, h: s.h, ops: s.ops }, problems: [...problems] };
}
