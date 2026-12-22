"use client";

import { useState } from "react";
import { ALBUMS, filterMedia, type Album, type Media } from "@/lib/media";
import { altOf, Photo } from "./photo";
import { Uploader } from "./uploader";

/** Choose photos from Media Corner, or add new ones on the spot. */
export function PhotoPicker({ media, chosen, max, onChange, onAdded, album = "rooms" }: { media: Media[]; chosen: string[]; max: number; onChange: (ids: string[]) => void; onAdded: (m: Media) => void; album?: Album }) {
  const [only, setOnly] = useState("");
  const [adding, setAdding] = useState(false);
  const photos = media.filter((m) => m.kind === "image");
  const shown = filterMedia(photos, { q: "", album: only, favourite: false });
  const toggle = (id: string) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : max === 1 ? [id] : chosen.length < max ? [...chosen, id] : chosen);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {["", ...Object.keys(ALBUMS)].filter((a) => !a || photos.some((m) => m.album === a)).map((a) => (
          <button key={a} type="button" aria-pressed={only === a} onClick={() => setOnly(a)} className={`btn small ${only === a ? "btn-on" : ""}`}>{a ? ALBUMS[a as Album] : "All photos"}</button>
        ))}
        <button type="button" className="btn small" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? "Close upload" : "Upload new"}</button>
      </div>
      {adding && <div className="mt-4"><Uploader photosOnly album={(only as Album) || album} onUploaded={(m) => { onAdded(m); }} /></div>}
      {shown.length ? (
        <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {shown.map((m) => {
            const on = chosen.indexOf(m.id);
            return (
              <li key={m.id}>
                <button type="button" aria-pressed={on >= 0} onClick={() => toggle(m.id)} className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 bg-sand transition-colors ${on >= 0 ? "border-green" : "border-transparent"}`}>
                  <Photo id={m.id} alt={altOf(m)} />
                  {on >= 0 && <span aria-hidden className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-green text-sm text-white">{max === 1 ? "✓" : on + 1}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-4 text-muted">{photos.length ? "No photos in this album." : "No photos yet. Upload a few to use them here."}</p>}
    </div>
  );
}
