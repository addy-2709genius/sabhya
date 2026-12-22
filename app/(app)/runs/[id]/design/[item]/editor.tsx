"use client";

import { strToU8, zip } from "fflate";
import Link from "next/link";
import { useState } from "react";
import { DesignCanvas, usePages } from "@/components/design-canvas";
import { PhotoPicker } from "@/components/photo-picker";
import { Notice, Page } from "@/components/ui";
import { useAutosave } from "@/components/use-autosave";
import { LAYOUTS, SIZES, type Design, type Layout, type Ratio } from "@/lib/design";
import { fileName, idsOn, loadPhoto, paint, save } from "@/lib/paint";
import type { Studio } from "@/lib/studio";

const RATIO: Record<Ratio, string> = { "1:1": "Square 1:1", "4:5": "Post 4:5", "9:16": "Story 9:16" };

export function Editor({ studio: first }: { studio: Studio }) {
  const [studio, setStudio] = useState(first);
  const [d, setD] = useState(first.design);
  const [at, setAt] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ error?: string; text?: string }>({});
  const { status, change, flush } = useAutosave(`/api/items/${studio.id}/design`, (r) => setWarnings((r as { warnings?: string[] } | null)?.warnings ?? []));
  const { pages, brand, problems } = usePages(d, studio);
  const index = Math.min(at, Math.max(0, pages.length - 1));
  const many = d.layout === "carousel";
  const put = (patch: Partial<Design>) => {
    const next = { ...d, ...patch };
    setD(next);
    change({ image: next });
  };
  const slides = d.slides.length ? d.slides : [""];
  const small = studio.media.filter((m) => d.photos.includes(m.id) && Math.min(m.width ?? 9999, m.height ?? 9999) < 700);
  const caption = [studio.body.hook, studio.body.caption, studio.body.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" "), studio.body.local_caption].filter(Boolean).join("\n\n");

  const files = async () => {
    const ids = idsOn(pages, brand);
    const images = new Map(await Promise.all(ids.map(async (id) => [id, await loadPhoto(id)] as const)));
    return Promise.all(pages.map(async (p) => {
      const c = Object.assign(document.createElement("canvas"), { width: p.w, height: p.h });
      paint(c.getContext("2d")!, p, images, brand, d.focus);
      return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), "image/png"));
    }));
  };
  const download = async (withCaption: boolean) => {
    setBusy(true);
    setNote({});
    try {
      await flush();
      const name = fileName(studio.body.title);
      const images = await files();
      if (!withCaption && images.length === 1) save(images[0], `${name}.png`);
      else {
        const parts: Record<string, Uint8Array> = {};
        for (const [i, b] of images.entries()) parts[images.length > 1 ? `${name}-${i + 1}.png` : `${name}.png`] = new Uint8Array(await b.arrayBuffer());
        parts["caption.txt"] = strToU8(caption);
        const packed = await new Promise<Uint8Array>((ok, no) => zip(parts, { level: 0 }, (e, z) => (e ? no(e) : ok(z))));
        save(new Blob([packed as BlobPart], { type: "application/zip" }), `${name}.zip`);
      }
      setNote({ text: "Saved to your downloads. Post it yourself when you are ready." });
    } catch {
      setNote({ error: "The image could not be made. Check your connection, then try again." });
    }
    setBusy(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setNote({ text: "Caption copied." });
    } catch {
      setNote({ error: "The caption could not be copied. The download has it in a text file." });
    }
  };

  return (
    <Page width="max-w-6xl">
      <div className="flex items-center justify-between gap-4">
        <Link href={`/runs/${studio.run_id}#draft-${studio.id}`} className="link small min-h-11 content-center text-muted">Back to the drafts</Link>
        <p role="status" className={`small ${status.state === "failed" ? "text-alert" : "text-muted"}`}>{status.state === "saving" ? "Saving" : status.state === "saved" ? "Saved" : status.state === "failed" ? status.error : "Saves as you change it"}</p>
      </div>
      <h1 className="mt-1 break-words">{studio.body.title}</h1>

      <div className="mt-8 gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <div className={`mx-auto ${d.ratio === "9:16" ? "max-w-80" : d.ratio === "1:1" ? "max-w-lg" : "max-w-md"}`}>
            <DesignCanvas pages={pages} index={index} brand={brand} focus={d.focus} label={`Preview: ${many && index ? slides[index - 1] : d.headline}`} className="w-full rounded-xl border border-line" />
          </div>
          {pages.length > 1 && (
            <ol className="mt-4 flex justify-center gap-2 overflow-x-auto pb-1">
              {pages.map((_, i) => (
                <li key={i} className="w-16 shrink-0"><button type="button" aria-label={`Show page ${i + 1}`} aria-pressed={i === index} onClick={() => setAt(i)} className={`block w-full overflow-hidden rounded-md border-2 ${i === index ? "border-green" : "border-transparent"}`}><DesignCanvas pages={pages} index={i} brand={brand} focus={d.focus} label="" className="w-full" /></button></li>
              ))}
            </ol>
          )}
          <div className="mx-auto mt-6 max-w-lg space-y-3">
            {problems.length > 0 && <Notice tone="alert"><p className="font-medium">Fix this before you download:</p><ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice>}
            {warnings.length > 0 && <Notice tone="alert"><p className="font-medium">Check these words:</p><ul className="list-disc pl-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}
            {small.length > 0 && <Notice>One photo is small and may look soft. A photo at least 1,080 pixels wide works best.</Notice>}
            {!["ready", "approved"].includes(studio.status) && <Notice>This draft is not approved yet. You can still design it.</Notice>}
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-main" disabled={busy || problems.length > 0 || !pages.length} onClick={() => download(true)}>{busy ? "Making the image" : many ? "Download pages and caption" : "Download image and caption"}</button>
              {!many && <button type="button" className="btn" disabled={busy || problems.length > 0 || !pages.length} onClick={() => download(false)}>PNG only</button>}
              <button type="button" className="btn" onClick={copy}>Copy caption</button>
            </div>
            <p role={note.error ? "alert" : "status"} className={`small text-center ${note.error ? "text-alert" : "text-muted"}`}>{note.error ?? note.text}</p>
          </div>
        </div>

        <div className="mt-10 space-y-8 lg:mt-0">
          <Group label="Layout">{(Object.keys(LAYOUTS) as Layout[]).map((l) => <button key={l} type="button" aria-pressed={d.layout === l} className={`btn small ${d.layout === l ? "btn-on" : ""}`} onClick={() => { setAt(0); put({ layout: l, ...(l === "prices" && d.rows.length < 2 && { rows: studio.rows.slice(0, 6).map((r) => r.name) }), ...(l === "offer" && !d.rows.length && { rows: studio.rows.slice(0, 1).map((r) => r.name) }) }); }}>{LAYOUTS[l]}</button>)}</Group>
          <Group label="Size">{(Object.keys(SIZES) as Ratio[]).map((r) => <button key={r} type="button" aria-pressed={d.ratio === r} className={`btn small ${d.ratio === r ? "btn-on" : ""}`} onClick={() => put({ ratio: r })}>{RATIO[r]}</button>)}</Group>

          <div className="space-y-4">
            <Words id="headline" label="Headline" value={d.headline} max={120} rows={2} set={(headline) => put({ headline })} />
            {!many && d.layout !== "prices" && <Words id="line" label="Second line" value={d.line} max={160} rows={2} set={(line) => put({ line })} />}
            {many && slides.map((s, i) => <Words key={i} id={`slide-${i}`} label={`Page ${i + 2}`} value={s} max={220} rows={2} focus={() => setAt(i + 1)} set={(v) => put({ slides: slides.map((x, n) => (n === i ? v : x)) })} remove={slides.length > 1 ? () => put({ slides: slides.filter((_, n) => n !== i) }) : undefined} />)}
            {many && slides.length < 9 && <button type="button" className="btn" onClick={() => put({ slides: [...slides, ""] })}>Add a page</button>}
            <Words id="cta" label={many ? "Call to action, on the last page" : "Call to action"} value={d.cta} max={60} set={(cta) => put({ cta })} />
          </div>

          {(d.layout === "offer" || d.layout === "prices") && (
            <fieldset>
              <legend className="font-medium">{d.layout === "offer" ? "Which price" : "Which prices"}</legend>
              <p className="small text-muted">From your confirmed facts. <Link href="/business/offerings" className="link">Change a price</Link></p>
              {studio.rows.map((r) => (
                <label key={r.name} className="flex min-h-11 items-center gap-3 border-b border-line py-1.5">
                  <input type={d.layout === "offer" ? "radio" : "checkbox"} name="rows" className="size-5 shrink-0 accent-green" checked={d.layout === "offer" ? d.rows[0] === r.name : d.rows.includes(r.name)} disabled={d.layout === "prices" && d.rows.length >= 8 && !d.rows.includes(r.name)}
                    onChange={() => put({ rows: d.layout === "offer" ? [r.name] : studio.rows.map((x) => x.name).filter((n) => (n === r.name ? !d.rows.includes(n) : d.rows.includes(n))) })} />
                  <span className="min-w-0 flex-1 break-words">{r.name}</span><span className="tabular-nums">{r.price}</span>
                </label>
              ))}
              {!studio.rows.length && <p className="mt-2">No confirmed prices yet.</p>}
            </fieldset>
          )}

          <div>
            <h2 className="text-xl">{many ? "Photos, in page order" : "Photo"}</h2>
            <div className="mt-3"><PhotoPicker media={studio.media.filter((m) => m.album !== "logo")} chosen={many ? d.photos : d.photos.slice(0, 1)} max={many ? 10 : 1} onChange={(photos) => put({ photos })} onAdded={(m) => { setStudio({ ...studio, media: [m, ...studio.media] }); put({ photos: many ? [...d.photos, m.id].slice(0, 10) : [m.id] }); }} album="outside" /></div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {(["x", "y"] as const).map((k) => (
                <div key={k}><label htmlFor={`focus-${k}`} className="small font-medium">{k === "x" ? "Move left or right" : "Move up or down"}</label><input id={`focus-${k}`} type="range" min={0} max={1} step={0.02} value={d.focus[k]} onChange={(e) => put({ focus: { ...d.focus, [k]: e.target.valueAsNumber } })} className="mt-2 block w-full accent-green" /></div>
              ))}
            </div>
            <p className="small mt-2 text-muted">The photo is cropped to fit, never stretched or retouched. The full photo layout darkens the lower part so the words can be read.</p>
          </div>

          <div>
            <h2 className="text-xl">Colours</h2>
            <div className="mt-3 flex flex-wrap items-end gap-5">
              {(["main", "second"] as const).map((k) => <div key={k}><label htmlFor={`colour-${k}`} className="small block font-medium">{k === "main" ? "Main" : "Second"}</label><input id={`colour-${k}`} type="color" value={d.colours[k]} onChange={(e) => put({ colours: { ...d.colours, [k]: e.target.value } })} className="mt-1.5 h-11 w-20 cursor-pointer rounded-lg border border-edge bg-surface p-1" /></div>)}
              <button type="button" className="btn" onClick={() => put({ colours: studio.brand.colours })}>Use brand colours</button>
            </div>
            <p className="small mt-2 text-muted">Text changes to dark or light by itself when a colour would make it hard to read.</p>
          </div>
        </div>
      </div>
    </Page>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div role="group" aria-label={label}><p className="font-medium">{label}</p><div className="mt-2 flex flex-wrap gap-2">{children}</div></div>;
}

function Words({ id, label, value, set, max, rows, remove, focus }: { id: string; label: string; value: string; set: (v: string) => void; max: number; rows?: number; remove?: () => void; focus?: () => void }) {
  const props = { id, value, maxLength: max, className: "field mt-1.5", onFocus: focus, onChange: (e: { target: { value: string } }) => set(e.target.value) };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3"><label htmlFor={id} className="font-medium">{label}</label>{remove && <button type="button" className="link small text-muted" onClick={remove} aria-label={`Remove ${label.toLowerCase()}`}>Remove</button>}</div>
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}
