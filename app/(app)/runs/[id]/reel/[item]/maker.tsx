"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { brandOf } from "@/components/design-canvas";
import { altOf, Photo } from "@/components/photo";
import { PhotoPicker } from "@/components/photo-picker";
import { Notice, Page, Progress } from "@/components/ui";
import { useAutosave } from "@/components/use-autosave";
import { canMakeVideo, drawAt, makeVideo, setStage, type Stage } from "@/lib/make-video";
import { fileName, fontsReady, save } from "@/lib/paint";
import { MOVES, REEL_LIMITS, reelProblems, reelSeconds, type Move, type Reel } from "@/lib/reel";
import type { Studio } from "@/lib/studio";

export function ReelMaker({ studio: start, first }: { studio: Studio; first: Reel }) {
  const [studio, setStudio] = useState(start);
  const [reel, setReel] = useState(first);
  const [stage, setStageState] = useState<Stage | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(1);
  const [able, setAble] = useState<boolean | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  const [planning, setPlanning] = useState(false);
  const [changing, setChanging] = useState<number | null>(null);
  const [note, setNote] = useState<{ error?: string; text?: string }>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const stop = useRef<AbortController>(null);
  const brand = useMemo(() => brandOf(studio), [studio]);
  const { status, change, flush } = useAutosave(`/api/items/${studio.id}/design`, (r) => setWarnings((r as { warnings?: string[] } | null)?.warnings ?? []));
  const total = reelSeconds(reel);
  const problems = [...reelProblems(reel), ...(stage?.problems ?? [])];
  const enough = reel.scenes.length >= REEL_LIMITS.minScenes;

  const put = (next: Reel) => {
    setReel(next);
    if (next.scenes.length >= REEL_LIMITS.minScenes) change({ reel: next });
  };
  const scene = (n: number, patch: Partial<Reel["scenes"][number]>) => put({ ...reel, scenes: reel.scenes.map((s, i) => (i === n ? { ...s, ...patch } : s)) });
  const move = (n: number, by: -1 | 1) => {
    const scenes = [...reel.scenes];
    [scenes[n], scenes[n + by]] = [scenes[n + by], scenes[n]];
    put({ ...reel, scenes });
  };

  useEffect(() => void canMakeVideo().catch(() => false).then(setAble), []);
  useEffect(() => {
    let on = true;
    fontsReady().catch(() => {}).then(() => setStage(reel, brand)).then((s) => on && setStageState(s), () => on && setNote({ error: "A photo could not be loaded. Reload the page to try again." }));
    return () => void (on = false);
  }, [reel, brand]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !stage) return;
    drawAt(ctx, stage, Math.min(time, reelSeconds(stage.reel) - 0.01));
    ctx.canvas.dataset.ready = "yes";
  }, [stage, time]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = performance.now();
    const tick = (now: number) => {
      const step = (now - last) / 1000;
      last = now;
      setTime((t) => (t + step >= total ? 0 : t + step));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, total]);
  useEffect(() => () => stop.current?.abort(), []);

  const plan = async () => {
    setPlanning(true);
    setNote({});
    try {
      const r = await fetch(`/api/items/${studio.id}/reel`, { method: "POST" });
      const reply = await r.json();
      if (r.ok) {
        put({ ...reply, colours: reel.colours });
        setTime(1);
        setNote({ text: "New plan ready. Change anything you like." });
      } else setNote({ error: reply.error });
    } catch {
      setNote({ error: "The connection dropped. Try again." });
    }
    setPlanning(false);
  };
  const download = async () => {
    if (!stage) return;
    setPlaying(false);
    setNote({});
    setMaking(0);
    stop.current = new AbortController();
    try {
      await flush();
      const blob = await makeVideo(stage, setMaking, stop.current.signal);
      save(blob, `${fileName(studio.body.title)}.mp4`);
      setNote({ text: "Saved to your downloads. It has no sound, so add music in Instagram if you want it." });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote({ error: "The video could not be made. Close other tabs, then try again." });
    }
    setMaking(null);
  };
  const copy = async () => {
    const { hook, caption, hashtags } = studio.body;
    try {
      await navigator.clipboard.writeText([hook, caption, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")].filter(Boolean).join("\n\n"));
      setNote({ text: "Caption copied." });
    } catch {
      setNote({ error: "The caption could not be copied. Copy it from the draft instead." });
    }
  };

  const photos = studio.media.filter((m) => m.album !== "logo");
  return (
    <Page width="max-w-6xl">
      <div className="flex items-center justify-between gap-4">
        <Link href={`/runs/${studio.run_id}#draft-${studio.id}`} className="link small min-h-11 content-center text-muted">Back to the drafts</Link>
        <p role="status" className={`small ${status.state === "failed" ? "text-alert" : "text-muted"}`}>{status.state === "saving" ? "Saving" : status.state === "saved" ? "Saved" : status.state === "failed" ? status.error : "Saves as you change it"}</p>
      </div>
      <h1 className="mt-1 break-words">{studio.body.title}</h1>
      <p className="mt-3 max-w-2xl text-muted">A silent video made from your own photos, on this device. No AI video is used, and nothing in the photos is changed.</p>

      <div className="mt-8 gap-12 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <canvas ref={canvas} width={1080} height={1920} role="img" aria-label={`Reel preview at ${Math.floor(time)} seconds`} className="mx-auto block w-full max-w-80 rounded-xl border border-line bg-sand" />
          <div className="mx-auto mt-4 flex max-w-80 items-center gap-3">
            <button type="button" className="btn small" disabled={!stage || making !== null} onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
            <input type="range" aria-label="Position in the reel" min={0} max={total} step={0.1} value={Math.min(time, total)} onChange={(e) => { setPlaying(false); setTime(e.target.valueAsNumber); }} className="min-w-0 flex-1 accent-green" />
            <span className="small tabular-nums text-muted">{total}s</span>
          </div>
          <div className="mx-auto mt-5 max-w-80 space-y-3">
            {problems.length > 0 && <Notice tone="alert"><ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice>}
            {warnings.length > 0 && <Notice tone="alert"><p className="font-medium">Check these words:</p><ul className="list-disc pl-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}
            {able === false && <Notice tone="alert">This browser cannot make MP4 video. Open this page in a current version of Chrome, Edge or Safari on a computer.</Notice>}
            {making === null ? (
              <button type="button" className="btn btn-main w-full" disabled={!able || !stage || problems.length > 0} onClick={download}>Make and download MP4</button>
            ) : (
              <div className="space-y-3"><Progress value={making} label="Making the video" /><p role="status" className="small text-muted">Making the video. Keep this tab open.</p><button type="button" className="btn w-full" onClick={() => stop.current?.abort()}>Stop</button></div>
            )}
            <button type="button" className="btn w-full" onClick={copy}>Copy caption</button>
            <p role={note.error ? "alert" : "status"} className={`small ${note.error ? "text-alert" : "text-muted"}`}>{note.error ?? note.text}</p>
          </div>
        </div>

        <div className="mt-10 lg:mt-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>Scenes</h2>
            <button type="button" className="btn" disabled={planning || photos.length < REEL_LIMITS.minScenes} onClick={plan}>{planning ? "Planning, up to a minute" : "Plan again with AI (1 call)"}</button>
          </div>
          <p className="small mt-1 text-muted">This plan came from your draft and photo labels. Editing it uses no AI. The last 3 seconds show your name and call to action.</p>
          <ol className="mt-5 divide-y divide-line border-y border-line">
            {reel.scenes.map((s, n) => {
              const m = studio.media.find((x) => x.id === s.photo);
              const from = reel.scenes.slice(0, n).reduce((t, x) => t + x.seconds, 0);
              return (
                <li key={n} className="py-5">
                  <div className="flex gap-5">
                    <button type="button" className="relative h-36 w-[5.0625rem] shrink-0 overflow-hidden rounded-lg bg-sand" aria-label={`Show scene ${n + 1}`} onClick={() => { setPlaying(false); setTime(from + 1); }}>{m && <Photo id={m.id} alt={altOf(m)} />}</button>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div>
                        <label htmlFor={`text-${n}`} className="font-medium">Scene {n + 1} text</label>
                        <input id={`text-${n}`} className="field mt-1.5" maxLength={REEL_LIMITS.text} value={s.text} placeholder="No text" onFocus={() => { setPlaying(false); setTime(from + 1); }} onChange={(e) => scene(n, { text: e.target.value })} />
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <div><label htmlFor={`sec-${n}`} className="small block font-medium">Seconds</label><select id={`sec-${n}`} className="field mt-1 w-24" value={s.seconds} onChange={(e) => scene(n, { seconds: Number(e.target.value) })}>{Array.from({ length: 13 }, (_, i) => 2 + i / 2).map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
                        <div><label htmlFor={`move-${n}`} className="small block font-medium">Movement</label><select id={`move-${n}`} className="field mt-1 w-40" value={s.move} onChange={(e) => scene(n, { move: e.target.value as Move })}>{Object.entries(MOVES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                      </div>
                      <div className="small flex flex-wrap gap-x-4">
                        <button type="button" className="link min-h-11" aria-expanded={changing === n} onClick={() => setChanging(changing === n ? null : n)}>Change photo</button>
                        {n > 0 && <button type="button" className="link min-h-11" onClick={() => move(n, -1)}>Move up</button>}
                        {n < reel.scenes.length - 1 && <button type="button" className="link min-h-11" onClick={() => move(n, 1)}>Move down</button>}
                        {reel.scenes.length > REEL_LIMITS.minScenes && <button type="button" className="link min-h-11 text-alert" onClick={() => put({ ...reel, scenes: reel.scenes.filter((_, i) => i !== n) })}>Remove</button>}
                      </div>
                    </div>
                  </div>
                  {changing === n && <div className="mt-4"><PhotoPicker media={photos} chosen={[s.photo]} max={1} album="outside" onChange={([photo]) => { if (photo) scene(n, { photo }); setChanging(null); }} onAdded={(x) => { setStudio({ ...studio, media: [x, ...studio.media] }); scene(n, { photo: x.id }); }} /></div>}
                </li>
              );
            })}
          </ol>
          {!enough && <p className="mt-4 text-muted">Add photos below until there are at least {REEL_LIMITS.minScenes} scenes.</p>}
          {reel.scenes.length < REEL_LIMITS.maxScenes && (
            <details className="mt-4" open={!enough}>
              <summary className="link min-h-11 content-center">Add a scene</summary>
              <div className="mt-3"><PhotoPicker media={photos} chosen={[]} max={1} album="outside" onChange={([photo]) => photo && put({ ...reel, scenes: [...reel.scenes, { photo, text: "", seconds: 3, move: "in" }] })} onAdded={(x) => { setStudio({ ...studio, media: [x, ...studio.media] }); put({ ...reel, scenes: [...reel.scenes, { photo: x.id, text: "", seconds: 3, move: "in" }] }); }} /></div>
            </details>
          )}
          <div className="mt-8"><label htmlFor="cta" className="font-medium">Call to action at the end</label><input id="cta" className="field mt-1.5" maxLength={60} value={reel.cta} onFocus={() => { setPlaying(false); setTime(total - 1); }} onChange={(e) => put({ ...reel, cta: e.target.value })} /></div>
          <div className="mt-6 flex flex-wrap items-end gap-5">
            {(["main", "second"] as const).map((k) => <div key={k}><label htmlFor={`colour-${k}`} className="small block font-medium">{k === "main" ? "End card" : "Button"}</label><input id={`colour-${k}`} type="color" value={reel.colours[k]} onChange={(e) => put({ ...reel, colours: { ...reel.colours, [k]: e.target.value } })} className="mt-1.5 h-11 w-20 cursor-pointer rounded-lg border border-edge bg-surface p-1" /></div>)}
            <button type="button" className="btn" onClick={() => put({ ...reel, colours: studio.brand.colours })}>Use brand colours</button>
          </div>
        </div>
      </div>
    </Page>
  );
}
