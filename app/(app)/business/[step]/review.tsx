"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Empty, Notice } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import type { FactRow } from "@/lib/brand";
import type { Media } from "@/lib/media";
import { StepFrame, type Nav } from "./step-frame";

const HEAD: Record<string, string> = { about: "About", details: "About", offerings: "Offers and prices", menu: "Menu", terms: "Terms", contact: "Contact" };
const ORDER = ["About", "Offers and prices", "Menu", "Terms", "Contact"];

/** Nothing reaches an agent until it is ticked here. */
export function Review({ nav, facts, left, documents }: { nav: Nav; facts: FactRow[]; left: string[]; documents: Media[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const waiting = facts.filter((f) => !f.confirmed_at);
  const act = async (body: object) => {
    setBusy("facts");
    setError(null);
    try {
      const r = await fetch("/api/facts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) setEditing(null);
      else setError((await r.json().catch(() => ({}))).error ?? "That did not work. Try again.");
    } catch {
      setError("The connection dropped. Try again.");
    }
    router.refresh();
    setBusy(null);
  };
  const read = async (m: Media) => {
    setBusy(m.id);
    setError(null);
    setNote(null);
    try {
      const r = await fetch(`/api/media/${m.id}/read`, { method: "POST" });
      const reply = await r.json();
      if (r.ok) setNote(`${reply.found ? `Found ${reply.found} new ${reply.found === 1 ? "fact" : "facts"} in ${m.name}. Check each one below.` : `No new facts were found in ${m.name}.`}${reply.unread ? " Only the first part was read, because it is long." : ""}`);
      else setError(reply.error);
    } catch {
      setError("The connection dropped. Try again.");
    }
    router.refresh();
    setBusy(null);
  };
  return (
    <StepFrame nav={nav} status={busy === "facts" ? { state: "saving" } : { state: "saved" }}>
      {error && <Notice tone="alert">{error}</Notice>}
      {note && <Notice>{note}</Notice>}
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-green-soft p-5">
          <p className="max-w-md"><span className="font-medium">{waiting.length === 1 ? "1 fact is" : `${waiting.length} facts are`} waiting.</span> Read them first. By confirming, you say they are true today.</p>
          <button type="button" className="btn btn-main" disabled={Boolean(busy)} onClick={() => act({ action: "confirm", ids: waiting.map((f) => f.id) })}>Confirm all {waiting.length}</button>
        </div>
      )}
      {left.length > 0 && <Notice>These confirmed facts do not fit in what an agent can read at once, so they are left out. Turn off less useful ones to make room: {left.slice(0, 6).join("; ")}{left.length > 6 && `; and ${left.length - 6} more`}.</Notice>}
      {facts.length === 0 && <Empty title="No facts yet" href="/business/details" action="Add company details">Fill in any section, or upload a PDF below. Each fact will appear here for you to confirm.</Empty>}
      {ORDER.map((h) => {
        const list = facts.filter((f) => (HEAD[f.section] ?? "About") === h);
        return list.length > 0 && (
          <section key={h} aria-label={h}>
            <h2>{h}</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {list.map((f) => (
                <li key={f.id} className="py-3">
                  {editing?.id === f.id ? (
                    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act({ action: "edit", id: f.id, text: editing.text }); }}>
                      <label htmlFor="fact" className="font-medium">Correct this fact</label>
                      <textarea id="fact" rows={3} maxLength={400} className="field" value={editing.text} onChange={(e) => setEditing({ id: f.id, text: e.target.value })} />
                      <div className="flex gap-3"><button className="btn btn-main" disabled={Boolean(busy)}>Save and confirm</button><button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button></div>
                    </form>
                  ) : (
                    <div className="flex items-start gap-3">
                      <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3 py-2">
                        <input type="checkbox" className="mt-1 size-5 shrink-0 accent-green" checked={Boolean(f.confirmed_at)} disabled={Boolean(busy)} onChange={(e) => act({ action: e.target.checked ? "confirm" : "unconfirm", ids: [f.id] })} />
                        <span className="min-w-0 whitespace-pre-line break-words">{f.text}{f.source === "document" && <span className="small block text-muted">From {documents.find((d) => d.id === f.media_id)?.name ?? "a PDF"}</span>}</span>
                      </label>
                      {f.source === "document" && (
                        <span className="small flex shrink-0 gap-3">
                          <button type="button" className="link min-h-11" onClick={() => setEditing({ id: f.id, text: f.text })}>Edit</button>
                          <button type="button" className="link min-h-11 text-alert" disabled={Boolean(busy)} onClick={() => act({ action: "remove", ids: [f.id] })}>Remove</button>
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section aria-labelledby="pdfs">
        <h2 id="pdfs">Facts from a PDF</h2>
        <p className="mt-1 text-muted">Upload a tariff card, menu, brochure or terms, then let Sabhya list what it says. The PDF’s text goes to Google Gemini, or Groq as a backup. On Gemini’s free plan, Google may use it to improve its products.</p>
        {documents.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {documents.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-words font-medium">{m.name}</span>
                <button type="button" className="btn" disabled={Boolean(busy)} onClick={() => read(m)}>{busy === m.id ? "Reading, up to a minute" : m.read_at ? "Read again" : "Find facts"}</button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4"><Uploader album="outside" onUploaded={() => router.refresh()} /></div>
      </section>
    </StepFrame>
  );
}
