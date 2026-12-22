"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/dates";
import type { ItemAction } from "@/lib/items";
import type { Entry } from "@/lib/planned";

const FORMAT: Record<string, string> = { post: "Post", carousel: "Carousel", reel_script: "Reel" };
const STATUS: Record<string, string> = { needs_changes: "Needs a change", ready: "Waiting for you to approve", draft: "Waiting for you to approve" };
const DEFAULT_TIME = "10:00";

/** The plan. Drag a post to another day, or open it to choose a day and time with the keyboard. */
export function Board({ entries, days, now, month }: { entries: Entry[]; days: string[]; now: string; month: string | null }) {
  const router = useRouter();
  /** Moves shown at once, until the server's answer replaces them. */
  const [moved, setMoved] = useState<Record<string, Partial<Entry>>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [say, setSay] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const list = entries.map((e) => ({ ...e, ...moved[e.id] })).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  const on = (d: string) => list.filter((e) => e.date === d);
  const busyDays = days.filter((d) => on(d).length);
  const chosen = list.find((e) => e.id === open);

  const act = async (e: Entry, action: ItemAction, show: Partial<Entry>, done: string) => {
    setBusy(true);
    setSay(null);
    setMoved((m) => ({ ...m, [e.id]: { ...m[e.id], ...show } }));
    let error: string | null = null;
    try {
      const r = await fetch(`/api/items/${e.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action) });
      if (!r.ok) error = (await r.json().catch(() => ({}))).error ?? "That did not work. Try again.";
    } catch {
      error = "The connection dropped. Try again.";
    }
    if (error) setMoved((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== e.id)));
    setSay(error ? { text: error, bad: true } : { text: done });
    setBusy(false);
    router.refresh();
    return !error;
  };
  const move = (e: Entry, date: string, time = e.time ?? e.idea ?? DEFAULT_TIME) => act(e, { action: "schedule", date, time }, { date, time }, `“${e.title}” is planned for ${formatDate(date)} at ${time}.`);
  const item = (e: Entry) => (
    <button
      key={e.id} type="button" draggable={!e.posted && !busy} onClick={() => setOpen(e.id)}
      onDragStart={(x) => { x.dataTransfer.setData("text/plain", e.id); x.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setOver(null)}
      className={`small block w-full break-words rounded-lg border px-2.5 py-2 text-left leading-snug transition-colors hover:border-green ${e.posted ? "border-line bg-sand text-muted" : e.time ? "cursor-grab border-line bg-green-soft" : "cursor-grab border-dashed border-edge bg-surface"}`}
    >
      <span className="font-medium">{e.title}</span>
      <span className="block text-muted">{FORMAT[e.format]}, {e.posted ? "posted" : e.time ?? (e.idea ? `suggested ${e.idea}` : "suggested day")}{!e.posted && STATUS[e.status] && `. ${STATUS[e.status]}`}</span>
    </button>
  );

  return (
    <>
      <p role={say?.bad ? "alert" : "status"} className={`mt-4 min-h-7 ${say?.bad ? "text-alert" : ""}`}>{say?.text}</p>
      {/* Phones get a list, because seven columns do not fit. */}
      <ul className="mt-2 divide-y divide-line border-y border-line md:hidden">
        {busyDays.map((d) => (
          <li key={d} className="py-4">
            <h2 className={`text-xl ${d === now ? "text-green" : ""}`}>{formatDate(d)}{d === now && ", today"}</h2>
            <div className="mt-2 space-y-2">{on(d).map(item)}</div>
          </li>
        ))}
      </ul>
      <div className="mt-2 hidden md:block">
        <div aria-hidden className="small grid grid-cols-7 text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <p key={d} className="px-2 pb-1">{d}</p>)}</div>
        <ol className="grid grid-cols-7 overflow-hidden rounded-xl border-l border-t border-line">
          {days.map((d) => (
            <li
              key={d} data-day={d} onDragOver={(x) => { x.preventDefault(); if (over !== d) setOver(d); }}
              onDrop={(x) => { x.preventDefault(); setOver(null); const e = list.find((i) => i.id === x.dataTransfer.getData("text/plain")); if (e && !e.posted && e.date !== d) void move(e, d); }}
              className={`min-w-0 border-b border-r border-line p-2 transition-colors ${month ? "min-h-32" : "min-h-80"} ${over === d ? "bg-green-soft" : ""}`}
            >
              <p className={`small tabular-nums ${d === now ? "font-semibold text-green" : !month || d.startsWith(month) ? "" : "text-muted"}`}>
                <span className="sr-only">{formatDate(d, true)}{d === now && ", today"}</span>
                <span aria-hidden>{Number(d.slice(8))}{d === now && " Today"}</span>
              </p>
              <div className="mt-1 space-y-1.5">{on(d).map(item)}</div>
            </li>
          ))}
        </ol>
      </div>
      {chosen && <Details key={chosen.id} e={chosen} busy={busy} say={say} onClose={() => setOpen(null)} onMove={(d, t) => move(chosen, d, t)} onPosted={(done) => act(chosen, { action: "posted", done }, { posted: done }, done ? `“${chosen.title}” is marked as posted.` : `“${chosen.title}” is back in your plan.`)} />}
    </>
  );
}

function Details({ e, busy, say, onClose, onMove, onPosted }: { e: Entry; busy: boolean; say: { text: string; bad?: boolean } | null; onClose: () => void; onMove: (date: string, time: string) => Promise<boolean>; onPosted: (done: boolean) => Promise<boolean> }) {
  const box = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(e.date);
  const [time, setTime] = useState(e.time ?? e.idea ?? DEFAULT_TIME);
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  const after = (ok: boolean) => ok && box.current?.close();
  return (
    <dialog ref={box} onClose={onClose} aria-labelledby="entry-h" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl bg-surface p-6">
      <h2 id="entry-h" className="break-words">{e.title}</h2>
      <p className="mt-1 text-muted">{FORMAT[e.format]}, {e.posted ? "marked as posted" : `${formatDate(e.date)}${e.time ? ` at ${e.time}` : ", suggested by the agents"}`}</p>
      {!e.posted && (
        <form className="mt-5" onSubmit={async (x) => { x.preventDefault(); after(await onMove(date, time)); }}>
          <div className="grid grid-cols-2 gap-4">
            <div><label htmlFor="move-date" className="font-medium">Day</label><input id="move-date" type="date" required className="field mt-1.5" value={date} onChange={(x) => setDate(x.target.value)} /></div>
            <div><label htmlFor="move-time" className="font-medium">Time in India</label><input id="move-time" type="time" required className="field mt-1.5" value={time} onChange={(x) => setTime(x.target.value)} /></div>
          </div>
          <button className="btn btn-main mt-4" disabled={busy}>{busy ? "Saving" : e.time ? "Move" : "Set this date"}</button>
        </form>
      )}
      {say?.bad && <p role="alert" className="mt-4 text-alert">{say.text}</p>}
      <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-5">
        <Link href={`/runs/${e.run_id}#draft-${e.id}`} className="btn">Open the draft</Link>
        {e.status === "approved" && <button type="button" className="btn" disabled={busy} onClick={async () => after(await onPosted(!e.posted))}>{e.posted ? "Not posted after all" : "Mark as posted"}</button>}
        <button type="button" className="btn" onClick={() => box.current?.close()}>Close</button>
      </div>
      {!e.posted && e.status !== "approved" && <p className="small mt-4 text-muted">Approve the draft to be able to mark it as posted.</p>}
    </dialog>
  );
}
