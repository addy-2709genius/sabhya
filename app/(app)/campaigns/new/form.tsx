"use client";

import { useActionState, useRef, useState } from "react";
import { startRun } from "@/app/actions";
import { FormMessage, Submit } from "@/components/form";
import { PhotoPicker } from "@/components/photo-picker";
import type { Media } from "@/lib/media";
import type { Suggestion } from "@/lib/suggest";

const CHANNELS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"]] as const;
const FORMATS = [["post", "Posts"], ["carousel", "Carousels"], ["reel_script", "Reels"]] as const;
const MODES = [["quick", "Quick", "3 drafts. The core agents only, about 14 AI calls."], ["full", "Full", "4 drafts. Every agent that fits your business, about 25 AI calls. It can use up a day’s free AI."]] as const;
const MAX_PHOTOS = 12;

function Choices({ name, label, options, chosen }: { name: string; label: string; options: readonly (readonly [string, string])[]; chosen: string[] }) {
  return (
    <fieldset>
      <legend className="font-medium">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-x-6">
        {options.map(([v, t]) => (
          <label key={v} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={`${name}_${v}`} defaultChecked={chosen.includes(v)} className="size-5 accent-green" />{t}</label>
        ))}
      </div>
    </fieldset>
  );
}

export function CampaignForm({ media: first, from, until, stays }: { media: Media[]; from: string; until: string; stays: boolean }) {
  const [state, action] = useActionState(startRun, {});
  const v = state.values ?? {};
  const [goal, setGoal] = useState("");
  const [dates, setDates] = useState({ from, until });
  const [media, setMedia] = useState(first);
  const [photos, setPhotos] = useState<string[]>([]);
  const [ideas, setIdeas] = useState<Suggestion[]>([]);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const chosen = (name: string, options: readonly (readonly [string, string])[], normal: string[]) => (state.values ? options.map(([o]) => o).filter((o) => v[`${name}_${o}`]) : normal);

  const suggest = async () => {
    setAsking(true);
    setProblem(null);
    try {
      const r = await fetch("/api/suggest", { method: "POST" });
      const reply = await r.json();
      if (r.ok) setIdeas(reply);
      else setProblem(reply.error);
    } catch {
      setProblem("The connection dropped. Try again.");
    }
    setAsking(false);
  };
  const take = (s: Suggestion) => {
    setGoal(s.goal);
    setDates({ from: s.post_from, until: s.post_until });
    box.current?.focus();
    box.current?.scrollIntoView({ block: "center" });
  };

  return (
    <form action={action} className="space-y-9">
      <div>
        <label htmlFor="goal" className="sr-only">What do you want to achieve?</label>
        <textarea ref={box} id="goal" name="goal" rows={3} required minLength={10} maxLength={500} value={goal} onChange={(e) => setGoal(e.target.value)} className="field text-lg" placeholder={stays ? "Fill our rooms for the Republic Day weekend, 23 to 26 January" : "Get more people to try our weekday lunch in January"} aria-describedby="goal-hint" />
        <p id="goal-hint" className="small mt-2 text-muted">If it depends on a festival or event, write its date. A draft that ignores your goal fails the final check.</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn" disabled={asking} onClick={suggest}>{asking ? "Thinking, up to a minute" : ideas.length ? "Suggest 3 others" : "Not sure? Suggest 3 campaigns"}</button>
          {!ideas.length && <p className="small text-muted">Uses your confirmed facts and dates in the next 11 weeks.</p>}
        </div>
        {problem && <p role="alert" className="mt-4 text-alert">{problem}</p>}
        {ideas.length > 0 && (
          <section aria-label="Suggested campaigns" className="mt-5">
            <ol className="divide-y divide-line border-y border-line">
              {ideas.map((s, n) => (
                <li key={n} className="arrive gap-6 py-5 sm:flex sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">{s.goal}</p>
                    <p className="small mt-1 text-green">{s.date}</p>
                    <p className="mt-2">{s.reason}</p>
                    <p className="small mt-2 text-muted">From your facts: {s.facts.join("; ")}</p>
                  </div>
                  <button type="button" className="btn mt-3 shrink-0 sm:mt-0" onClick={() => take(s)}>Use this</button>
                </li>
              ))}
            </ol>
            <p className="small mt-3 text-muted">Written by AI from your facts, with no figures about demand. Festivals that move each year, such as Diwali, Holi and Eid, are not listed. Type those in with their date.</p>
          </section>
        )}
      </div>

      <div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div><label htmlFor="post_from" className="font-medium">First posting day</label><input id="post_from" name="post_from" type="date" required className="field mt-1.5" value={dates.from} onChange={(e) => setDates({ ...dates, from: e.target.value })} /></div>
          <div><label htmlFor="post_until" className="font-medium">Last posting day</label><input id="post_until" name="post_until" type="date" required className="field mt-1.5" value={dates.until} onChange={(e) => setDates({ ...dates, until: e.target.value })} /></div>
        </div>
        <p className="small mt-2 text-muted">Up to 31 days.{stays && " To win bookings, start at least two weeks before the stay."}</p>
      </div>

      <section aria-labelledby="photos-h">
        <h2 id="photos-h" className="text-xl">Photos for this campaign</h2>
        <p className="small mt-1 text-muted">Choose up to {MAX_PHOTOS}, or none. {photos.length > 0 && `${photos.length} chosen. `}Agents read your labels to plan around them. The photos themselves are not sent to an AI.</p>
        <div className="mt-4"><PhotoPicker media={media} chosen={photos} max={MAX_PHOTOS} onChange={setPhotos} onAdded={(m) => { setMedia((all) => [m, ...all]); setPhotos((p) => (p.length < MAX_PHOTOS ? [...p, m.id] : p)); }} album="outside" /></div>
        <input type="hidden" name="photos" value={photos.join()} />
      </section>

      <div className="grid gap-5 sm:grid-cols-2">
        <Choices name="channel" label="Where you post" options={CHANNELS} chosen={chosen("channel", CHANNELS, ["instagram"])} />
        <Choices name="format" label="What to make" options={FORMATS} chosen={chosen("format", FORMATS, ["post", "reel_script"])} />
      </div>
      <fieldset>
        <legend className="font-medium">How many agents</legend>
        {MODES.map(([m, t, d]) => (
          <label key={m} className="mt-1 flex min-h-11 items-start gap-2 py-1.5"><input type="radio" name="mode" value={m} defaultChecked={(v.mode ?? "quick") === m} className="mt-0.5 size-5 shrink-0 accent-green" /><span>{t}<span className="small block text-muted">{d}</span></span></label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="language" className="font-medium">Local language (optional, full campaigns only)</label>
        <p id="language-hint" className="small text-muted">Agents also write each caption in this language.</p>
        <input id="language" name="language" maxLength={40} defaultValue={v.language} placeholder="Hindi" className="field mt-1.5" aria-describedby="language-hint" />
      </div>
      <FormMessage {...state} />
      <Submit busy="Starting">Start the campaign</Submit>
    </form>
  );
}
