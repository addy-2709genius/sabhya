"use client";

import { useState } from "react";
import type { Snapshot } from "@/lib/runs";

/** The plan waits here until the owner answers or skips. */
export function Questions({ data, send, refresh }: { data: Snapshot; send: (answers: Record<string, string>) => Promise<string | null>; refresh: () => Promise<void> }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (a: Record<string, string>) => {
    setBusy(true);
    setError(await send(a));
    await refresh();
    setBusy(false);
  };
  const any = Object.values(answers).some((v) => v.trim());
  return (
    <form aria-labelledby="questions-h" className="max-w-3xl border-b border-line py-6" onSubmit={(e) => { e.preventDefault(); void go(answers); }}>
      <h2 id="questions-h">Questions before the plan starts</h2>
      <p className="mt-1 text-[0.9375rem] text-muted">Agents use only what you tell them. Anything you leave blank is left out of the posts, not guessed.</p>
      {data.timing && <p className="mt-3 border-l-2 border-green pl-3">{data.timing}</p>}
      <div className="mt-5 space-y-5">
        {data.questions.map((q, n) => {
          const id = `question-${n}`;
          const set = (v: string) => setAnswers({ ...answers, [q.text]: v });
          if (q.kind === "yesno")
            return (
              <fieldset key={q.text}>
                <legend className="font-medium">{q.text}</legend>
                <div className="mt-1.5 flex gap-6">
                  {["Yes", "No"].map((v) => (
                    <label key={v} className="flex min-h-11 items-center gap-2">
                      <input type="radio" name={id} className="size-5 accent-green" checked={answers[q.text] === v} onChange={() => set(v)} />{v}
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          return (
            <div key={q.text}>
              <label htmlFor={id} className="font-medium">{q.text}</label>
              <input id={id} type={q.kind === "date" ? "date" : "text"} maxLength={300} className={`field mt-1.5 ${q.kind === "date" ? "max-w-56" : ""}`} value={answers[q.text] ?? ""} onChange={(e) => set(e.target.value)} />
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-4 text-alert">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button className="btn btn-main" disabled={busy || !any}>{busy ? "Saving" : "Save answers and continue"}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => go({})}>Skip all</button>
      </div>
    </form>
  );
}
