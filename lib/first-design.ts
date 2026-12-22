import type { Design, PriceRow } from "./design";
import type { Body, Format } from "./engine/types";
import { ALBUMS, type Media } from "./media";

/** The design a draft starts with. Code chooses, so it costs no AI call, and the owner can change all of it. */

type Photo = Pick<Media, "id" | "label" | "album" | "favourite">;
const stems = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? []).map((w) => w.replace(/(?:es|s)$/, "").slice(0, 6)).filter((w) => !["the", "and", "with", "our", "for", "you", "from", "near"].includes(w)));

/** Photos whose labels share the most words with the text come first. Then ones not used yet, then favourites. */
export function rankPhotos<T extends Photo>(text: string, photos: T[], used: string[] = []): T[] {
  const want = stems(text);
  const score = (p: Photo) => [...stems(`${p.label} ${ALBUMS[p.album]}`)].filter((w) => want.has(w)).length * 2 - (used.includes(p.id) ? 3 : 0) + (p.favourite ? 0.5 : 0);
  return photos.filter((p) => p.album !== "logo" && p.album !== "documents").map((p, i) => ({ p, i, s: score(p) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.p);
}

/** A whole sentence or clause that is short enough, or nothing. It never cuts one off. */
export function shortest(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const parts = t.split(/(?<=[.!?])\s+/);
  return parts[0].length <= max ? parts[0] : (t.split(/(?<=[,;:])\s+/)[0].replace(/[,;:]$/, "").length <= max ? t.split(/(?<=[,;:])\s+/)[0].replace(/[,;:]$/, "") : "");
}

export function firstDesign(item: { format: Format; position: number; body: Body }, o: { photos: Photo[]; used?: string[]; rows: PriceRow[]; contact: string; colours: Design["colours"] }): Design {
  const b = item.body;
  const text = [b.title, b.hook, b.caption].join(" ").toLowerCase();
  const priced = o.rows.filter((r) => text.includes(r.name.toLowerCase()));
  const shows = priced.some((r) => text.replace(/,/g, "").includes(r.price.replace(/[^\d.]/g, "").replace(/^\./, "")));
  const layout: Design["layout"] = item.format === "carousel" ? "carousel" : /\b(?:menu|price list|tariff|rates)\b/.test(text) && o.rows.length > 2 ? "prices" : shows ? "offer" : item.position % 2 ? "split" : "photo";
  const slides = item.format === "carousel" ? (b.slides ?? []).filter((s) => s.trim()) : [];
  // Writers often repeat the hook as the first slide. The cover already has it.
  const rest = slides.length > 1 ? slides.slice(1) : slides;
  // Pages choose before the cover, because a page is about one thing and the cover can use any good photo.
  const inner = rest.reduce<string[]>((got, s) => [...got, ...rankPhotos(s, o.photos, got).slice(0, 1).map((p) => p.id)], []);
  const photos = item.format === "carousel"
    ? [...rankPhotos(`${b.image_idea} ${b.hook}`, o.photos, inner).slice(0, 1).map((p) => p.id), ...inner]
    : rankPhotos(`${b.image_idea} ${text}`, o.photos, o.used).slice(0, 1).map((p) => p.id);
  return {
    layout, ratio: item.format === "reel_script" ? "9:16" : "4:5", photos: photos.slice(0, 10),
    headline: shortest(b.hook, 90) || shortest(b.title, 90), line: item.format === "carousel" ? "" : shortest(b.caption, layout === "photo" ? 72 : 110), cta: shortest(o.contact, 48) || "Message us to ask",
    slides: rest.map((s) => s.slice(0, 220)).slice(0, 9), rows: (layout === "prices" ? o.rows : priced.length ? priced : o.rows).slice(0, layout === "prices" ? 6 : 1).map((r) => r.name),
    colours: o.colours, focus: { x: 0.5, y: 0.5 },
  };
}
