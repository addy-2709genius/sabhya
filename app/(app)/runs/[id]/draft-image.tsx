"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DesignCanvas, usePages } from "@/components/design-canvas";
import { Notice } from "@/components/ui";
import type { ContentItem } from "@/lib/runs";
import type { Studio } from "@/lib/studio";

/** The finished image of a draft, made from the owner's photo and the draft's own words. */
export function DraftImage({ item }: { item: ContentItem }) {
  const [studio, setStudio] = useState<Studio | "error" | null>(null);
  useEffect(() => {
    let on = true;
    fetch(`/api/items/${item.id}/design`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((s) => on && setStudio(s), () => on && setStudio("error"));
    return () => void (on = false);
  }, [item.id]);
  if (studio === "error") return <div className="mt-4"><Notice tone="alert">The image could not be prepared. Reload the page to try again.</Notice></div>;
  if (!studio) return <div className="skeleton mt-4 aspect-[4/5] w-56" role="status"><span className="sr-only">Preparing the image</span></div>;
  return <Preview studio={studio} />;
}

function Preview({ studio }: { studio: Studio }) {
  const { pages, brand, problems } = usePages(studio.design, studio);
  const reel = studio.format === "reel_script";
  const href = `/runs/${studio.run_id}/${reel ? "reel" : "design"}/${studio.id}`;
  return (
    <div className="mt-4 flex flex-wrap items-end gap-5">
      <Link href={href} className={`block shrink-0 overflow-hidden rounded-xl border border-line ${reel ? "w-40" : "w-56"}`}>
        <DesignCanvas pages={pages} index={0} brand={brand} focus={studio.design.focus} label={`${reel ? "Cover" : "Image"} for ${studio.body.title}: ${studio.design.headline}`} className="w-full" />
      </Link>
      <div className="max-w-60">
        <Link href={href} className="btn">{reel ? "Make the reel" : pages.length > 1 ? `Edit and download ${pages.length} pages` : "Edit and download image"}</Link>
        <p className="small mt-3 text-muted">{problems.length ? `Needs a change first: ${problems[0]}` : reel ? "A short video from your own photos." : "Made from your photo. What it shows is not changed."}</p>
      </div>
    </div>
  );
}
