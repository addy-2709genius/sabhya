"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { altOf, Photo } from "@/components/photo";
import { Empty, Notice, PageHead } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { ALBUMS, filterMedia, LIMITS, mediaUrl, size, type Album, type Media } from "@/lib/media";

const ask = async (id: string, method: "PATCH" | "DELETE", body?: object) => {
  try {
    const r = await fetch(`/api/media/${id}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    const reply = await r.json().catch(() => ({}));
    return r.ok ? { data: reply } : { error: (reply.error as string) ?? "That did not work. Try again." };
  } catch {
    return { error: "The connection dropped. Try again." };
  }
};

export function MediaCorner({ initial }: { initial: Media[] }) {
  const [all, setAll] = useState(initial);
  const [q, setQ] = useState("");
  const [album, setAlbum] = useState("");
  const [favourite, setFavourite] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = filterMedia(all, { q, album, favourite });
  const used = all.reduce((n, m) => n + m.bytes, 0);
  const put = (m: Media) => setAll((list) => list.map((x) => (x.id === m.id ? m : x)));
  const star = async (m: Media) => {
    put({ ...m, favourite: !m.favourite });
    const r = await ask(m.id, "PATCH", { favourite: !m.favourite });
    setError(r.error ?? null);
    if (r.error) put(m);
  };
  const current = all.find((m) => m.id === open);
  return (
    <>
      <PageHead title="Media Corner">Your photos and documents. Only your account can open them. {all.length > 0 && `Using ${size(used)} of ${size(LIMITS.total)}.`}</PageHead>
      <div className="mt-8"><Uploader album={(album && album !== "documents" ? album : "rooms") as Album} onUploaded={(m) => setAll((list) => [m, ...list])} /></div>
      {error && <div className="mt-4"><Notice tone="alert">{error}</Notice></div>}
      {all.length > 0 ? (
        <>
          <div className="mt-10 flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-72">
              <label htmlFor="find" className="font-medium">Search</label>
              <input id="find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Label, file name or album" className="field mt-1.5" />
            </div>
            <button type="button" className={`btn ${favourite ? "btn-on" : ""}`} aria-pressed={favourite} onClick={() => setFavourite(!favourite)}>Favourites</button>
          </div>
          <div role="group" aria-label="Albums" className="mt-4 flex flex-wrap gap-2">
            {["", ...Object.keys(ALBUMS)].map((a) => {
              const n = a ? all.filter((m) => m.album === a).length : all.length;
              return <button key={a} type="button" aria-pressed={album === a} onClick={() => setAlbum(a)} className={`btn small ${album === a ? "btn-on" : ""}`}>{a ? ALBUMS[a as Album] : "Everything"} <span className="text-muted">{n}</span></button>;
            })}
          </div>
          {shown.length ? (
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
              {shown.map((m) => (
                <li key={m.id} className="relative">
                  <button type="button" onClick={() => setOpen(m.id)} aria-label={`Open ${altOf(m)}`} className="group block w-full text-left">
                    <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-sand">
                      {m.kind === "image" ? <Photo id={m.id} alt="" className={`transition-transform duration-500 ease-calm group-hover:scale-[1.03] ${m.album === "logo" ? "object-contain p-3" : "object-cover"}`} /> : <span className="grid h-full place-items-center font-heading text-3xl text-muted">PDF</span>}
                    </span>
                    <span className="small mt-2 block truncate font-medium">{altOf(m)}</span>
                    <span className="small block text-muted">{ALBUMS[m.album]}</span>
                  </button>
                  <button type="button" onClick={() => star(m)} aria-pressed={m.favourite} aria-label={`Favourite ${altOf(m)}`} className={`absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-surface/90 text-xl leading-none ${m.favourite ? "text-green" : "text-muted"}`}>{m.favourite ? "★" : "☆"}</button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-6 text-muted">Nothing matches. Try another word or album.</p>}
        </>
      ) : <div className="mt-10"><Empty title="No files yet">Add photos of your place, products and people. Posts and reels are made only from what you add here.</Empty></div>}
      {current && <Preview key={current.id} media={current} onClose={() => setOpen(null)} onSaved={put} onGone={() => { setAll((l) => l.filter((x) => x.id !== current.id)); setOpen(null); }} />}
    </>
  );
}

function Preview({ media: m, onClose, onSaved, onGone }: { media: Media; onClose: () => void; onSaved: (m: Media) => void; onGone: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [label, setLabel] = useState(m.label);
  const [album, setAlbum] = useState(m.album);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<string | null>(null);
  useEffect(() => box.current?.showModal(), []);
  const save = async () => {
    setBusy("Saving");
    const r = await ask(m.id, "PATCH", { label, ...(m.kind === "image" && { album }) });
    setBusy(null);
    if (r.error) return setError(r.error);
    onSaved(r.data);
    onClose();
  };
  const remove = async () => {
    setBusy("Deleting");
    const r = await ask(m.id, "DELETE");
    setBusy(null);
    if (r.error) return setError(r.error);
    onGone();
  };
  const readIt = async () => {
    setBusy("Reading");
    setError(null);
    try {
      const r = await fetch(`/api/media/${m.id}/read`, { method: "POST" });
      const reply = await r.json();
      if (r.ok) setRead(readMessage(reply));
      else setError(reply.error);
    } catch {
      setError("The connection dropped. Try again.");
    }
    setBusy(null);
  };
  return (
    <dialog ref={box} onClose={onClose} aria-label={altOf(m)} className="m-auto w-[min(60rem,calc(100vw-2rem))] rounded-2xl bg-surface p-0">
      <div className="grid md:grid-cols-[3fr_2fr]">
        <div className="relative min-h-64 bg-sand md:min-h-[28rem]">
          {m.kind === "image" ? <Photo id={m.id} full alt={altOf(m)} className="object-contain" /> : <div className="grid h-full min-h-64 place-items-center p-6 text-center"><div><p className="font-heading text-4xl text-muted">PDF</p><a className="btn mt-4" href={mediaUrl(m.id)} target="_blank" rel="noreferrer">Open the PDF</a></div></div>}
        </div>
        <form className="flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <h2 className="break-words text-xl">{m.name}</h2>
          <p className="small text-muted">{m.width && `${m.width} by ${m.height}, `}{size(m.bytes)}</p>
          <div>
            <label htmlFor="label" className="font-medium">Label</label>
            <p className="small text-muted">Say what it shows. Sabhya uses this to match photos to posts.</p>
            <input id="label" maxLength={160} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Valley room at sunrise" className="field mt-1.5" />
          </div>
          {m.kind === "image" && (
            <div>
              <label htmlFor="album" className="font-medium">Album</label>
              <select id="album" value={album} onChange={(e) => setAlbum(e.target.value as Album)} className="field mt-1.5">{Object.entries(ALBUMS).filter(([k]) => k !== "documents").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </div>
          )}
          {m.kind === "pdf" && (
            <div>
              <button type="button" className="btn" disabled={Boolean(busy)} onClick={readIt}>{busy === "Reading" ? "Reading, up to a minute" : m.read_at || read ? "Read it again" : "Find facts in this PDF"}</button>
              <p className="small mt-2 text-muted">Its text goes to Google Gemini, or Groq as a backup. On Gemini’s free plan, Google may use it to improve its products.</p>
            </div>
          )}
          {read && <Notice>{read} <Link href="/business/review" className="link">Check the facts</Link></Notice>}
          {error && <Notice tone="alert">{error}</Notice>}
          <div className="mt-auto flex flex-wrap gap-3 pt-2">
            <button className="btn btn-main" disabled={Boolean(busy)}>{busy === "Saving" ? "Saving" : "Save"}</button>
            <button type="button" className="btn" onClick={onClose}>Close</button>
            {sure ? <button type="button" className="btn border-alert text-alert" disabled={Boolean(busy)} onClick={remove}>{busy === "Deleting" ? "Deleting" : "Yes, delete it"}</button> : <button type="button" className="btn text-alert" onClick={() => setSure(true)}>Delete</button>}
          </div>
          {sure && <p className="small text-alert">This cannot be undone. Designs that use it will need another photo.</p>}
        </form>
      </div>
    </dialog>
  );
}

function readMessage(r: { found: number; dropped: number; unread: boolean }) {
  return [
    r.found ? `Found ${r.found} new ${r.found === 1 ? "fact" : "facts"}. Agents will not use them until you confirm them.` : "No new facts were found.",
    r.dropped > 0 && `${r.dropped} left out because the PDF did not clearly say them.`,
    r.unread && "Only the first part was read, because the PDF is long.",
  ].filter(Boolean).join(" ");
}
