"use client";

import { useId, useRef, useState } from "react";
import { ACCEPT, ALBUMS, LIMITS, size, type Album, type Media } from "@/lib/media";
import { upload } from "@/lib/upload";
import { Progress } from "./ui";

type Job = { id: number; file: File; album: Album; percent: number; state: "waiting" | "sending" | "done" | "failed"; error?: string };
let next = 0;

/** Drop files or choose them, confirm the right to use them, then watch them upload. */
export function Uploader({ album, onUploaded, photosOnly }: { album: Album; onUploaded: (m: Media) => void; photosOnly?: boolean }) {
  const [picked, setPicked] = useState<File[]>([]);
  const [target, setTarget] = useState<Album>(album);
  const [rights, setRights] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const busy = jobs.some((j) => j.state === "waiting" || j.state === "sending");
  const change = (job: number, patch: Partial<Job>) => setJobs((all) => all.map((j) => (j.id === job ? { ...j, ...patch } : j)));

  const choose = (list: FileList | null) => {
    const files = [...(list ?? [])].slice(0, 40);
    if (!files.length) return;
    setPicked((p) => [...p, ...files]);
    setTarget(album);
    setRights(false);
  };
  const send = async (batch: Job[]) => {
    const queue = [...batch];
    // Two at a time keeps a slow phone connection moving.
    await Promise.all([0, 1].map(async () => {
      for (let j = queue.shift(); j; j = queue.shift()) {
        const job = j;
        change(job.id, { state: "sending", error: undefined, percent: 2 });
        try {
          const media = await upload(job.file, job.album, (percent) => change(job.id, { percent }));
          change(job.id, { state: "done", percent: 100 });
          onUploaded(media);
        } catch (e) {
          change(job.id, { state: "failed", error: (e as Error).message });
        }
      }
    }));
  };
  const start = () => {
    const batch = picked.map((file): Job => ({ id: next++, file, album: target, percent: 0, state: "waiting" }));
    setJobs((all) => [...all.filter((j) => j.state === "failed"), ...batch]);
    setPicked([]);
    void send(batch);
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files); }}
        className={`rounded-xl border border-dashed px-5 py-8 text-center transition-colors ${over ? "border-green bg-green-soft" : "border-edge bg-surface"}`}
      >
        <p className="font-medium">Drop {photosOnly ? "photos" : "photos or PDFs"} here</p>
        <p className="small mt-1 text-muted">{photosOnly ? "JPG, PNG or WebP." : `JPG, PNG, WebP or PDF. PDFs up to ${size(LIMITS.pdf)}.`} Big photos are made smaller for you.</p>
        <input ref={input} id={`${id}-file`} type="file" multiple accept={photosOnly ? ACCEPT.replace(",application/pdf", "") : ACCEPT} className="sr-only" onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />
        <label htmlFor={`${id}-file`} className="btn mt-4 cursor-pointer has-focus-visible:outline-2">Choose files</label>
      </div>

      {picked.length > 0 && (
        <div className="card arrive mt-4">
          <h3>{picked.length === 1 ? picked[0].name : `${picked.length} files ready`}</h3>
          {picked.some((f) => f.type !== "application/pdf") && (
            <div className="mt-3">
              <label htmlFor={`${id}-album`} className="font-medium">Album</label>
              <select id={`${id}-album`} value={target} onChange={(e) => setTarget(e.target.value as Album)} className="field mt-1.5 max-w-64">
                {Object.entries(ALBUMS).filter(([k]) => k !== "documents").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          )}
          <label className="mt-4 flex items-start gap-3">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-1 size-5 shrink-0 accent-green" />
            <span>I own {picked.length === 1 ? "this file" : "these files"} or have permission to use {picked.length === 1 ? "it" : "them"} in marketing, and anyone who can be recognised has agreed.</span>
          </label>
          <p className="small mt-3 text-muted">Photos stay in your private storage and are not sent to an AI. If you ask Sabhya to read a PDF, its text goes to Google Gemini. On the free plan, Google may use that text to improve its products.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn btn-main" disabled={!rights} onClick={start}>Upload {picked.length === 1 ? "file" : `${picked.length} files`}</button>
            <button type="button" className="btn" onClick={() => setPicked([])}>Cancel</button>
          </div>
        </div>
      )}

      {jobs.length > 0 && (
        <ul className="mt-4 space-y-3" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.id}>
              <p className="small flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate">{j.file.name}</span>
                <span className={`shrink-0 ${j.state === "failed" ? "text-alert" : "text-muted"}`}>{j.state === "done" ? "Uploaded" : j.state === "failed" ? "Not uploaded" : j.state === "waiting" ? "Waiting" : `${j.percent}%`}</span>
              </p>
              {j.state === "failed" ? (
                <p className="small text-alert">{j.error} <button type="button" className="link min-h-11" onClick={() => send([j])}>Try again</button></p>
              ) : <div className="mt-1"><Progress value={j.percent} label={`Uploading ${j.file.name}`} /></div>}
            </li>
          ))}
          {!busy && <li><button type="button" className="link small min-h-11" onClick={() => setJobs([])}>Clear this list</button></li>}
        </ul>
      )}
    </div>
  );
}
