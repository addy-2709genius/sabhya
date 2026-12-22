"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SaveState } from "@/components/use-autosave";
import type { stepsFor } from "@/lib/profile";

export type Nav = { steps: ReturnType<typeof stepsFor>; index: number; percent: number };

/** Title, progress, saved state, and the way forward and back. The same for every step. */
export function StepFrame({ nav, status, onLeave, children }: { nav: Nav; status?: SaveState; onLeave?: () => Promise<boolean>; children: React.ReactNode }) {
  const router = useRouter();
  const [going, setGoing] = useState(false);
  const { steps, index } = nav;
  const step = steps[index];
  const go = async (to: string, mustSave: boolean) => {
    setGoing(true);
    const ok = onLeave ? await onLeave() : true;
    if (ok || !mustSave) {
      router.push(to);
      router.refresh();
    } else setGoing(false);
  };
  const next = steps[index + 1] ? `/business/${steps[index + 1].key}` : "/campaigns/new";
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <Link href="/business" className="link small min-h-11 content-center text-muted">All sections</Link>
        <p role="status" className={`small ${status?.state === "failed" ? "text-alert" : "text-muted"}`}>{status?.state === "saving" ? "Saving" : status?.state === "saved" ? "Saved" : status?.state === "failed" ? "Not saved" : "Saves as you type"}</p>
      </div>
      <ol aria-label={`Step ${index + 1} of ${steps.length}`} className="mt-3 flex gap-1.5">
        {steps.map((s, i) => (
          <li key={s.key} className="flex-1"><Link href={`/business/${s.key}`} title={s.title} aria-label={s.title} aria-current={i === index ? "step" : undefined} className="block py-3"><span className={`block h-1.5 rounded-full transition-colors duration-500 ${i <= index ? "bg-green" : "bg-line"}`} /></Link></li>
        ))}
      </ol>
      <h1 className="mt-6">{step.title}</h1>
      <p className="mt-3 max-w-2xl text-muted">{step.why}</p>
      <div className="arrive mt-8 space-y-7">{children}</div>
      {status?.error && status.state === "failed" && <p role="alert" className="mt-6 border-l-2 border-alert pl-3 text-alert">{status.error}</p>}
      <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button type="button" className="btn btn-main" disabled={going} onClick={() => go(next, true)}>{steps[index + 1] ? `Next: ${steps[index + 1].title}` : "Plan a campaign"}</button>
        {steps[index + 1] && <button type="button" className="btn" disabled={going} onClick={() => go(next, false)}>Skip for now</button>}
        {index > 0 && <button type="button" className="link min-h-11 px-2" disabled={going} onClick={() => go(`/business/${steps[index - 1].key}`, true)}>Back</button>}
      </div>
    </>
  );
}
