import type { Brand } from "./design";
import { reelEnd, reelOverlay, SIZES, type Page } from "./design";
import { loadPhoto, measure, paint } from "./paint";
import { layersAt, moveCrop, reelSeconds, type Reel } from "./reel";

/** Browser only. Draws a reel frame by frame and packs it as an MP4 on the owner's own device. */

export const FPS = 30;
const [W, H] = SIZES["9:16"];
export type Stage = { reel: Reel; brand: Brand; overlays: Page[]; end: Page; images: Map<string, ImageBitmap>; problems: string[] };

export async function setStage(reel: Reel, brand: Brand): Promise<Stage> {
  const over = reel.scenes.map((s) => reelOverlay(s.text, brand, measure));
  const end = reelEnd(reel.cta, reel.colours, brand, measure);
  const ids = [...new Set([...reel.scenes.map((s) => s.photo), ...(brand.logo ? [brand.logo.id] : [])])];
  const images = new Map(await Promise.all(ids.map(async (id) => [id, await loadPhoto(id)] as const)));
  return { reel, brand, overlays: over.map((o) => o.page), end: end.page, images, problems: [...new Set([...over.flatMap((o) => o.problems), ...end.problems])] };
}

const MID = { x: 0.5, y: 0.5 };
export function drawAt(ctx: CanvasRenderingContext2D, s: Stage, t: number) {
  ctx.imageSmoothingQuality = "high";
  const last = s.reel.scenes.length;
  const layers = layersAt(s.reel, t);
  for (const l of layers) {
    ctx.save();
    ctx.globalAlpha = l.alpha;
    if (l.scene === last) paint(ctx, s.end, s.images, s.brand, MID);
    else {
      const { photo, move } = s.reel.scenes[l.scene];
      const img = s.images.get(photo);
      if (img) {
        const c = moveCrop({ w: img.width, h: img.height }, { w: W, h: H }, move, l.progress);
        ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, W, H);
      }
    }
    ctx.restore();
  }
  // The logo stays still while photos change. Only the words and their shade fade.
  const front = layers.find((l) => l.text > 0 && l.scene < last) ?? layers.at(-1)!;
  const closing = layers.find((l) => l.scene === last);
  if (front.scene < last) {
    const page = s.overlays[front.scene];
    const isMark = (o: Page["ops"][number]) => o.k === "fill" || o.k === "logo" || (o.k === "text" && o.y < 500);
    ctx.save();
    ctx.globalAlpha = front.text;
    paint(ctx, { ...page, ops: page.ops.filter((o) => !isMark(o)) }, s.images, s.brand, MID);
    ctx.globalAlpha = closing ? 1 - closing.alpha : 1;
    paint(ctx, { ...page, ops: page.ops.filter(isMark) }, s.images, s.brand, MID);
    ctx.restore();
  }
}

export async function canMakeVideo() {
  if (typeof VideoEncoder === "undefined") return false;
  const { canEncodeVideo } = await import("mediabunny");
  return canEncodeVideo("avc", { width: W, height: H, frameRate: FPS, bitrate: 8_000_000 });
}

export async function makeVideo(s: Stage, onProgress: (percent: number) => void, signal: AbortSignal): Promise<Blob> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output } = await import("mediabunny");
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const source = new CanvasSource(canvas, { codec: "avc", bitrate: 8_000_000, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  const frames = Math.round(reelSeconds(s.reel) * FPS);
  try {
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) throw new DOMException("Stopped", "AbortError");
      drawAt(ctx, s, i / FPS);
      await source.add(i / FPS, 1 / FPS);
      if (i % 10 === 0) {
        onProgress(Math.round((i / frames) * 98));
        // Lets the page answer clicks while it works.
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  return new Blob([target.buffer!], { type: "video/mp4" });
}
