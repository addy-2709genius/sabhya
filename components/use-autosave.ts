"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = { state: "idle" | "saving" | "saved" | "failed"; error?: string };

/** Saves changes a moment after typing stops. Requests go one at a time, so an older one can never win. */
export function useAutosave(url: string, onSaved?: (reply: unknown) => void) {
  const [status, setStatus] = useState<SaveState>({ state: "idle" });
  const waiting = useRef<Record<string, unknown>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const told = useRef(onSaved);
  useEffect(() => void (told.current = onSaved));
  const running = useRef<Promise<boolean> | null>(null);

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (running.current) await running.current;
    if (!Object.keys(waiting.current).length) return true;
    const patch = waiting.current;
    waiting.current = {};
    setStatus({ state: "saving" });
    const job = (async () => {
      let error = "The connection dropped. Your changes are still on this screen.";
      try {
        const r = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
        if (r.ok) {
          const reply = await r.json().catch(() => null);
          told.current?.(reply);
          setStatus({ state: "saved" });
          return true;
        }
        error = (await r.json().catch(() => ({}))).error ?? "Your changes could not be saved. Try again.";
      } catch {}
      waiting.current = { ...patch, ...waiting.current };
      setStatus({ state: "failed", error });
      return false;
    })();
    running.current = job;
    const ok = await job;
    running.current = null;
    return ok;
  }, [url]);

  const change = useCallback((patch: Record<string, unknown>) => {
    waiting.current = { ...waiting.current, ...patch };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  }, [flush]);

  // Leaving the page must not lose the last few words.
  useEffect(() => {
    const leave = () => {
      if (!Object.keys(waiting.current).length) return;
      void fetch(url, { method: "PATCH", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(waiting.current) });
      waiting.current = {};
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      clearTimeout(timer.current);
      leave();
    };
  }, [url]);
  return { status, change, flush };
}
