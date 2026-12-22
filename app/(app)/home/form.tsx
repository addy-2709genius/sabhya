"use client";

import { useActionState } from "react";
import { startRun } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

const CHANNELS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"]] as const;
const FORMATS = [["post", "Posts"], ["carousel", "Carousels"], ["reel_script", "Reel scripts"]] as const;
const MODES = [["quick", "Quick", "3 drafts. The core agents only, about 14 AI calls."], ["full", "Full", "4 drafts. Every agent that fits your business, about 25 AI calls. It can use up a day's free AI."]] as const;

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

export function GoalForm() {
  const [state, action] = useActionState(startRun, {});
  const v = state.values ?? {};
  const chosen = (name: string, options: readonly (readonly [string, string])[], normal: string[]) => (state.values ? options.map(([o]) => o).filter((o) => v[`${name}_${o}`]) : normal);
  return (
    <form action={action} className="mt-6 space-y-5">
      <Field name="goal" label="Your goal" rows={3} required minLength={10} maxLength={500} defaultValue={v.goal} placeholder="Plan Diwali week for my homestay" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="post_from" label="First posting day" type="date" required defaultValue={v.post_from} />
        <Field name="post_until" label="Last posting day" type="date" required defaultValue={v.post_until} />
      </div>
      <p className="text-[0.9375rem] text-muted">Choose up to 31 days. To win bookings, start posting at least two weeks before the stay. If your goal depends on a festival or event, write its date in the goal.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Choices name="channel" label="Where you post" options={CHANNELS} chosen={chosen("channel", CHANNELS, ["instagram"])} />
        <Choices name="format" label="What to make" options={FORMATS} chosen={chosen("format", FORMATS, ["post", "reel_script"])} />
      </div>
      <fieldset>
        <legend className="font-medium">Type of run</legend>
        {MODES.map(([m, t, d]) => (
          <label key={m} className="mt-1 flex min-h-11 items-start gap-2 py-1.5"><input type="radio" name="mode" value={m} defaultChecked={(v.mode ?? "quick") === m} className="mt-0.5 size-5 shrink-0 accent-green" /><span>{t}<span className="block text-[0.9375rem] text-muted">{d}</span></span></label>
        ))}
      </fieldset>
      <Field name="language" label="Local language (optional, full runs only)" hint="Agents also write each caption in this language. Leave blank for English only." maxLength={40} defaultValue={v.language} placeholder="Hindi" />
      <FormMessage {...state} />
      <Submit busy="Starting">Start the run</Submit>
    </form>
  );
}
