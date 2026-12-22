"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { compose, type Brand, type Design } from "@/lib/design";
import { fontsReady, idsOn, loadPhoto, measure, paint } from "@/lib/paint";
import type { Studio } from "@/lib/studio";

export function brandOf(s: Pick<Studio, "brand" | "media">): Brand {
  const logo = s.media.find((m) => m.id === s.brand.logo);
  return { name: s.brand.name, logo: logo?.width && logo.height ? { id: logo.id, ratio: logo.width / logo.height } : null };
}

/** Lays a design out as soon as the fonts are ready, because text width depends on them. */
export function usePages(design: Design, studio: Studio) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    void fontsReady().catch(() => {}).then(() => on && setReady(true));
    return () => void (on = false);
  }, []);
  const brand = useMemo(() => brandOf(studio), [studio]);
  const out = useMemo(() => (ready ? compose(design, brand, studio.rows, measure) : null), [ready, design, brand, studio.rows]);
  return { brand, pages: out?.pages ?? [], problems: out?.problems ?? [] };
}

export function DesignCanvas({ pages, index, brand, focus, label, className = "" }: { pages: ReturnType<typeof usePages>["pages"]; index: number; brand: Brand; focus: Design["focus"]; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const page = pages[index];
  useEffect(() => {
    if (!page) return;
    let on = true;
    void (async () => {
      const ids = idsOn([page], brand);
      const got = await Promise.allSettled(ids.map(loadPhoto));
      const ctx = ref.current?.getContext("2d");
      if (!on || !ctx) return;
      setFailed(got.some((g) => g.status === "rejected"));
      const images = new Map(got.flatMap((g, i) => (g.status === "fulfilled" ? [[ids[i], g.value] as const] : [])));
      // Drawn near the size it is shown at. A full-size drawing shrunk by the browser has jagged letters.
      const scale = Math.min(1, (ctx.canvas.clientWidth * Math.max(2, devicePixelRatio)) / page.w || 1);
      const [width, height] = [Math.round(page.w * scale), Math.round(page.h * scale)];
      if (ctx.canvas.width !== width || ctx.canvas.height !== height) Object.assign(ctx.canvas, { width, height });
      ctx.setTransform(width / page.w, 0, 0, height / page.h, 0, 0);
      paint(ctx, page, images, brand, focus);
      ctx.canvas.dataset.ready = "yes";
    })();
    return () => void (on = false);
  }, [page, brand, focus]);
  return (
    <>
      <canvas ref={ref} role="img" aria-label={label} width={page?.w ?? 1080} height={page?.h ?? 1350} className={`block bg-sand ${className}`} />
      {failed && <p role="alert" className="small mt-2 text-alert">A photo could not be loaded. Reload the page to try again.</p>}
    </>
  );
}
