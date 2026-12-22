import { crop, type Brand, type Font, type Measure, type Page } from "./design";
import { mediaUrl } from "./media";

/** Browser only. Draws a page on a canvas with the site's own fonts and the owner's photos. */

const family = (f: Font) => `${getComputedStyle(document.documentElement).getPropertyValue(f === "head" ? "--font-marcellus" : "--font-figtree") || "serif"}, "Noto Sans Devanagari", sans-serif`;
export const fontOf = (f: Font, size: number, weight: number) => `${weight} ${size}px ${family(f)}`;

/** Text measured before the fonts arrive would be the wrong width. */
export const fontsReady = () => Promise.all([["head", 400], ["body", 400], ["body", 500], ["body", 600]].map(([f, w]) => document.fonts.load(fontOf(f as Font, 40, w as number), "Aa₹")));

let pen: CanvasRenderingContext2D | null = null;
export const measure: Measure = (text, font, size, weight) => {
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.font = fontOf(font, size, weight);
  return pen.measureText(text).width;
};

const loaded = new Map<string, Promise<ImageBitmap>>();
export function loadPhoto(id: string): Promise<ImageBitmap> {
  let p = loaded.get(id);
  if (!p) {
    p = fetch(mediaUrl(id)).then(async (r) => {
      if (!r.ok) throw new Error("A photo could not be loaded.");
      return createImageBitmap(await r.blob());
    });
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return p;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export function paint(ctx: Ctx, page: Page, images: Map<string, ImageBitmap>, brand: Brand, focus: { x: number; y: number }) {
  ctx.imageSmoothingQuality = "high";
  for (const o of page.ops) {
    ctx.save();
    if (o.k === "photo") {
      const img = images.get(o.id);
      if (o.radius) {
        ctx.beginPath();
        ctx.roundRect(o.x, o.y, o.w, o.h, o.radius);
        ctx.clip();
      }
      if (img) {
        const c = crop({ w: img.width, h: img.height }, o, focus);
        ctx.drawImage(img, c.x, c.y, c.w, c.h, o.x, o.y, o.w, o.h);
      } else {
        ctx.fillStyle = "#cfcfc6";
        ctx.fillRect(o.x, o.y, o.w, o.h);
      }
    } else if (o.k === "fill") {
      ctx.fillStyle = o.colour;
      ctx.beginPath();
      ctx.roundRect(o.x, o.y, o.w, o.h, o.radius ?? 0);
      ctx.fill();
    } else if (o.k === "shade") {
      const g = ctx.createLinearGradient(0, o.y, 0, o.y + o.h);
      const at = (a: number) => o.colour + Math.round(a * 255).toString(16).padStart(2, "0");
      // Eased, so the shade has no visible edge in the photo.
      for (let i = 0; i <= 8; i++) g.addColorStop((o.solidFrom * i) / 8, at(o.alpha * (i / 8) ** 1.6));
      g.addColorStop(1, at(o.alpha));
      ctx.fillStyle = g;
      ctx.fillRect(o.x, o.y, o.w, o.h);
    } else if (o.k === "logo") {
      const img = brand.logo && images.get(brand.logo.id);
      if (img) ctx.drawImage(img, o.x, o.y, o.w, o.h);
    } else {
      ctx.fillStyle = o.colour;
      ctx.font = fontOf(o.font, o.size, o.weight);
      ctx.textAlign = o.align;
      ctx.textBaseline = "alphabetic";
      const x = o.align === "left" ? o.x : o.align === "right" ? o.x + o.w : o.x + o.w / 2;
      const step = o.size * o.leading;
      o.lines.forEach((l, i) => ctx.fillText(l, x, o.y + step * i + step / 2 + o.size * 0.35));
    }
    ctx.restore();
  }
}

export const idsOn = (pages: Page[], brand: Brand) => [...new Set([...pages.flatMap((p) => p.ops.flatMap((o) => (o.k === "photo" ? o.id : []))), ...(brand.logo ? [brand.logo.id] : [])])];

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const fileName = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "post";
