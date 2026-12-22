/** Colour sums for designs: contrast, and the main colours of a logo. */
export type Rgb = [number, number, number];
export const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const toHex = (c: Rgb) => `#${c.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("")}`;

export function luminance([r, g, b]: Rgb) {
  const f = (n: number) => ((n /= 255) <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** Text needs 4.5. Large text could use 3, but a post is often seen very small. */
export const MIN_CONTRAST = 4.5;
const DARK: Rgb = [26, 28, 25];
const LIGHT: Rgb = [255, 255, 255];
/** `wanted` if it can be read on `back`, otherwise near-black or white, whichever is clearer. */
export function readable(back: string, wanted?: string): string {
  const b = toRgb(back);
  if (wanted && contrast(toRgb(wanted), b) >= MIN_CONTRAST) return wanted;
  const best = contrast(DARK, b) >= contrast(LIGHT, b) ? DARK : LIGHT;
  // On a mid grey neither is enough. Pure black or white always is.
  return contrast(best, b) >= MIN_CONTRAST ? toHex(best) : contrast([0, 0, 0], b) >= contrast(LIGHT, b) ? "#000000" : "#ffffff";
}
export const mix = (a: string, b: string, t: number) => toHex(toRgb(a).map((n, i) => n * (1 - t) + toRgb(b)[i] * t) as Rgb);

/** Up to `max` clearly different colours from an image's pixels, most used first. Ignores see-through, white and near-black. */
export function mainColours(pixels: Uint8ClampedArray, max = 4): string[] {
  const bins = new Map<number, { n: number; c: Rgb }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (a < 200 || Math.min(r, g, b) > 238 || Math.max(r, g, b) < 24) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? { n: 0, c: [0, 0, 0] as Rgb };
    bin.n++;
    bin.c = [bin.c[0] + r, bin.c[1] + g, bin.c[2] + b];
    bins.set(key, bin);
  }
  const out: Rgb[] = [];
  for (const { n, c } of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const avg = c.map((x) => x / n) as Rgb;
    if (out.every((o) => Math.hypot(o[0] - avg[0], o[1] - avg[1], o[2] - avg[2]) > 60)) out.push(avg);
    if (out.length === max) break;
  }
  return out.map(toHex);
}
