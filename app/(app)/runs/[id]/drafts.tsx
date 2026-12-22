"use client";

import { useCallback, useEffect, useState } from "react";
import { toIndia } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import type { Body } from "@/lib/engine/types";
import { DraftImage } from "./draft-image";
import { canDecide } from "@/lib/can-decide";
import type { ItemAction } from "@/lib/items";
import type { ContentItem, ItemVersion, Snapshot } from "@/lib/runs";

const STATUS: Record<string, string> = { draft: "Not checked yet", needs_changes: "Needs a change", ready: "Checks passed", approved: "Approved", rejected: "Rejected" };
const TONE: Record<string, string> = { needs_changes: "text-alert", rejected: "text-alert", ready: "text-green", approved: "text-green" };
const CHANNEL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn" };
const kind = (i: ContentItem) => `${CHANNEL[i.channel]} ${i.format === "post" ? "post" : i.format === "carousel" ? "carousel" : "reel"}`;
const tagLine = (b: Body) => b.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
const when = (instant: string) => {
  const t = toIndia(instant);
  return `${formatDate(t.date)} at ${t.time}`;
};

export function Drafts({ data, refresh }: { data: Snapshot; refresh: () => Promise<void> }) {
  const open = canDecide(data.run);
  return (
    <>
      <p className="mt-1 text-[0.9375rem] text-muted">
        {open ? "Edit, approve or reject each draft. Sabhya does not post for you: copy a draft and post it yourself." : "You can edit and approve drafts when the run ends, because agents may still rewrite them."}
      </p>
      <div className="mt-4 divide-y divide-line border-y border-line">
        {data.items.map((i) => <Draft key={i.id} item={i} open={open} refresh={refresh} />)}
      </div>
    </>
  );
}

function Draft({ item, open: runOpen, refresh }: { item: ContentItem; open: boolean; refresh: () => Promise<void> }) {
  const [mode, setMode] = useState<"view" | "edit" | "reject" | "versions" | "date">("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const b = item.body;
  const open = runOpen && !item.posted_at;
  const warnings = item.check_result?.issues ?? [];

  const act = async (action: ItemAction) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${item.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action) });
      if (res.ok) {
        await refresh();
        setMode("view");
      } else setError((await res.json().catch(() => ({}))).error ?? "That did not work. Try again.");
    } catch {
      setError("The connection dropped. Try again.");
    }
    setBusy(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([b.hook, b.caption, tagLine(b)].filter(Boolean).join("\n\n"));
      setCopied("Copied");
    } catch {
      setCopied("Could not copy. Select the text instead.");
    }
    setTimeout(() => setCopied(null), 2500);
  };
  const toggle = (m: typeof mode) => {
    setError(null);
    setMode(mode === m ? "view" : m);
  };

  return (
    <article id={`draft-${item.id}`} className="scroll-mt-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="min-w-0 break-words font-semibold">{b.title}</h3>
        <p className={`text-[0.9375rem] ${TONE[item.status] ?? "text-muted"}`}>{item.posted_at ? "You marked this as posted" : item.status === "draft" && open ? "Edited, waiting for you to approve" : (STATUS[item.status] ?? item.status)}</p>
      </div>
      <p className="text-[0.9375rem] text-muted">
        {kind(item)}
        {item.scheduled_for ? `, planned for ${when(item.scheduled_for)}` : item.suggested_date && `, suggested for ${formatDate(item.suggested_date)}${item.suggested_time ? ` at ${item.suggested_time}` : ""}`}
        {item.current_version > 1 && `, version ${item.current_version}`}
      </p>

      {mode === "edit" ? (
        <EditForm item={item} busy={busy} onSave={(body) => act({ action: "edit", version: item.current_version, body })} onCancel={() => toggle("edit")} />
      ) : (
        <>
          {!!warnings.length && (
            <ul className="mt-4 space-y-3 border-l-2 border-alert pl-4">
              {warnings.map((x, n) => (
                <li key={n} className="break-words">
                  {x.quote && <p className="font-medium">“{x.quote}”</p>}
                  <p>{x.problem}</p>
                  {x.suggestion && <p className="text-muted">Suggestion: {x.suggestion}</p>}
                </li>
              ))}
            </ul>
          )}
          {item.status !== "rejected" && runOpen && <DraftImage key={item.current_version} item={item} />}
          <BodyView body={b} format={item.format} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {open && item.status !== "approved" && (
              <button className="btn btn-main" disabled={busy} onClick={() => act({ action: "approve", version: item.current_version })}>{warnings.length ? "Approve anyway" : "Approve"}</button>
            )}
            {open && <button className="btn" disabled={busy} onClick={() => toggle("edit")}>Edit</button>}
            {open && item.status !== "rejected" && <button className="btn" disabled={busy} aria-expanded={mode === "reject"} onClick={() => toggle("reject")}>Reject</button>}
            {open && item.status !== "rejected" && <button className="btn" disabled={busy} aria-expanded={mode === "date"} onClick={() => toggle("date")}>{item.scheduled_for ? "Change date" : "Set date"}</button>}
            {runOpen && item.status === "approved" && <button className="btn" disabled={busy} onClick={() => act({ action: "posted", done: !item.posted_at })}>{item.posted_at ? "Not posted after all" : "Mark as posted"}</button>}
            <button className="btn" onClick={copy}>{item.format === "post" ? "Copy post" : "Copy caption"}</button>
            {item.current_version > 1 && <button className="btn" aria-expanded={mode === "versions"} onClick={() => toggle("versions")}>Older versions</button>}
            <span role="status" className="text-[0.9375rem]">{copied}</span>
          </div>
          {mode === "reject" && <RejectForm id={item.id} busy={busy} onReject={(note) => act({ action: "reject", version: item.current_version, note })} />}
          {mode === "date" && <DateForm item={item} busy={busy} act={act} />}
          {mode === "versions" && <Versions item={item} open={open} busy={busy} onRestore={(from) => act({ action: "restore", version: item.current_version, from })} />}
        </>
      )}
      {error && <p role="alert" className="mt-3 text-alert">{error}</p>}
    </article>
  );
}

function BodyView({ body: b, format }: { body: Body; format: string }) {
  const seconds = b.scenes.reduce((n, s) => n + s.seconds, 0);
  return (
    <>
      {b.scenes.length > 0 && (
        <div className="mt-4">
          <h4 className="font-medium">Scenes, about {seconds} seconds</h4>
          <ol className="mt-2 list-decimal space-y-3 pl-5 marker:text-muted">
            {b.scenes.map((s, n) => (
              <li key={n} className="break-words">
                <p>{s.shot} <span className="text-muted">({s.seconds}s)</span></p>
                {s.voice && <p className="text-muted">Voice: {s.voice}</p>}
                {s.on_screen && <p className="text-muted">On screen: {s.on_screen}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
      {!!b.slides?.length && (
        <div className="mt-4">
          <h4 className="font-medium">{b.slides.length} slides</h4>
          <ol className="mt-2 list-decimal space-y-2 pl-5 marker:text-muted">{b.slides.map((s, n) => <li key={n} className="break-words">{s}</li>)}</ol>
        </div>
      )}
      <div className="mt-4 max-w-prose whitespace-pre-line break-words">
        <p className="font-medium">{b.hook}</p>
        <p className="mt-2">{b.caption}</p>
        <p className="mt-2 text-muted">{tagLine(b)}</p>
        {b.local_caption && <p className="mt-4"><span className="block font-medium">In your local language</span>{b.local_caption}</p>}
      </div>
      {b.image_idea && <p className="mt-4 break-words text-[0.9375rem]"><span className="font-medium">{format === "post" ? "Photo to take: " : "Cover: "}</span>{b.image_idea}</p>}
    </>
  );
}

function Text({ id, label, value, set, rows, max }: { id: string; label: string; value: string; set: (v: string) => void; rows?: number; max: number }) {
  const props = { id, value, maxLength: max, className: "field mt-1.5", onChange: (e: { target: { value: string } }) => set(e.target.value) };
  return (
    <div>
      <label htmlFor={id} className="font-medium">{label}</label>
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}

function EditForm({ item, busy, onSave, onCancel }: { item: ContentItem; busy: boolean; onSave: (b: Body) => void; onCancel: () => void }) {
  const [b, setB] = useState(item.body);
  const [tags, setTags] = useState(tagLine(item.body));
  const put = (patch: Partial<Body>) => setB({ ...b, ...patch });
  const scene = (n: number, patch: Partial<Body["scenes"][number]>) => put({ scenes: b.scenes.map((s, i) => (i === n ? { ...s, ...patch } : s)) });
  const id = (s: string) => `${item.id}-${s}`;
  return (
    <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); onSave({ ...b, hashtags: tags.split(/[\s,]+/).filter((t) => t.replace(/#/g, "")) }); }}>
      <Text id={id("title")} label="Title, for you only" value={b.title} set={(title) => put({ title })} max={120} />
      {b.scenes.map((s, n) => (
        <fieldset key={n} className="space-y-3 border-l border-line pl-4">
          <legend className="font-medium">Scene {n + 1}</legend>
          <Text id={id(`shot${n}`)} label="Shot" value={s.shot} set={(shot) => scene(n, { shot })} rows={2} max={500} />
          <Text id={id(`voice${n}`)} label="Voice" value={s.voice} set={(voice) => scene(n, { voice })} rows={2} max={500} />
          <Text id={id(`screen${n}`)} label="On screen" value={s.on_screen} set={(on_screen) => scene(n, { on_screen })} max={300} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <label htmlFor={id(`sec${n}`)} className="block font-medium">Seconds</label>
              <input id={id(`sec${n}`)} type="number" min={1} max={90} step="any" required className="field mt-1.5 max-w-28" value={Number.isNaN(s.seconds) ? "" : s.seconds} onChange={(e) => scene(n, { seconds: e.target.valueAsNumber })} />
            </div>
            {b.scenes.length > 1 && <button type="button" className="btn" onClick={() => put({ scenes: b.scenes.filter((_, i) => i !== n) })}>Remove scene {n + 1}</button>}
          </div>
        </fieldset>
      ))}
      {item.format === "reel_script" && b.scenes.length < 12 && (
        <button type="button" className="btn" onClick={() => put({ scenes: [...b.scenes, { seconds: 4, shot: "", voice: "", on_screen: "" }] })}>Add a scene</button>
      )}
      {item.format === "carousel" && (b.slides ?? []).map((s, n) => (
        <Text key={n} id={id(`slide${n}`)} label={`Slide ${n + 1}`} value={s} set={(v) => put({ slides: b.slides!.map((x, i) => (i === n ? v : x)) })} rows={2} max={300} />
      ))}
      <Text id={id("hook")} label="First line" value={b.hook} set={(hook) => put({ hook })} rows={2} max={300} />
      <Text id={id("caption")} label="Caption" value={b.caption} set={(caption) => put({ caption })} rows={7} max={2000} />
      {b.local_caption !== undefined && b.local_caption !== "" && <Text id={id("local")} label="Caption in your local language" value={b.local_caption} set={(local_caption) => put({ local_caption })} rows={7} max={2000} />}
      <Text id={id("tags")} label="Hashtags" value={tags} set={setTags} rows={2} max={1000} />
      <Text id={id("image")} label={item.format === "post" ? "Photo to take" : "Cover photo"} value={b.image_idea} set={(image_idea) => put({ image_idea })} rows={2} max={600} />
      <p className="text-[0.9375rem] text-muted">Saving keeps the old version. Prices and risky wording are checked again, but an agent does not reread your edit.</p>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-main" disabled={busy}>{busy ? "Saving" : "Save new version"}</button>
        <button type="button" className="btn" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function RejectForm({ id, busy, onReject }: { id: string; busy: boolean; onReject: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); onReject(note); }}>
      <Text id={`${id}-note`} label="Why? (optional, saved in the decision log)" value={note} set={setNote} rows={2} max={500} />
      <button className="btn btn-main" disabled={busy}>{busy ? "Saving" : "Reject this draft"}</button>
    </form>
  );
}

function DateForm({ item, busy, act }: { item: ContentItem; busy: boolean; act: (a: ItemAction) => void }) {
  const now = item.scheduled_for ? toIndia(item.scheduled_for) : { date: item.suggested_date ?? "", time: item.suggested_time ?? "" };
  const [date, setDate] = useState(now.date);
  const [time, setTime] = useState(now.time);
  return (
    <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); act({ action: "schedule", date, time }); }}>
      <div className="flex flex-wrap gap-4">
        <div><label htmlFor={`${item.id}-date`} className="block font-medium">Day</label><input id={`${item.id}-date`} type="date" required className="field mt-1.5" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label htmlFor={`${item.id}-time`} className="block font-medium">Time in India</label><input id={`${item.id}-time`} type="time" required className="field mt-1.5" value={time} onChange={(e) => setTime(e.target.value)} /></div>
      </div>
      <p className="text-[0.9375rem] text-muted">This is a plan for you. Sabhya does not post it.</p>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-main" disabled={busy}>{busy ? "Saving" : "Save date"}</button>
        {item.scheduled_for && <button type="button" className="btn" disabled={busy} onClick={() => act({ action: "unschedule" })}>Remove date</button>}
      </div>
    </form>
  );
}

function Versions({ item, open, busy, onRestore }: { item: ContentItem; open: boolean; busy: boolean; onRestore: (version: number) => void }) {
  const [list, setList] = useState<ItemVersion[] | "loading" | "error">("loading");
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/items/${item.id}`, { cache: "no-store" });
      setList(res.ok ? await res.json() : "error");
    } catch {
      setList("error");
    }
  }, [item.id]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  if (list === "loading") return <p role="status" className="mt-4 text-muted">Loading older versions</p>;
  if (list === "error") return <p role="alert" className="mt-4 text-alert">The older versions could not be loaded. <button className="link" onClick={() => { setList("loading"); void load(); }}>Try again</button></p>;
  return (
    <ul className="mt-4 divide-y divide-line border-t border-line">
      {list.filter((v) => v.version !== item.current_version).map((v) => (
        <li key={v.version} className="py-4">
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-medium">Version {v.version}, {v.author === "owner" ? "your edit" : "written by an agent"}, {when(v.created_at)}</summary>
            <BodyView body={v.body} format={item.format} />
            {open && <button className="btn mt-4" disabled={busy} onClick={() => onRestore(v.version)}>Use version {v.version} again</button>}
          </details>
        </li>
      ))}
    </ul>
  );
}
