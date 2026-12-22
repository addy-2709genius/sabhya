"use client";

import { useActionState } from "react";
import { saveBrand } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

type Props = {
  industries: { slug: string; name: string; is_ready: boolean }[];
  brand: { name: string; industry_slug: string; location: string; facts: string; contact: string; voice: string } | null;
};

export function SetupForm({ industries, brand }: Props) {
  const [state, action] = useActionState(saveBrand, {});
  const v = state.values ?? { name: brand?.name, industry: brand?.industry_slug, location: brand?.location, facts: brand?.facts, contact: brand?.contact, voice: brand?.voice };
  const chosen = v.industry ?? industries.find((i) => i.is_ready)?.slug;
  return (
    <form action={action} className="mt-8 space-y-7">
      <Field name="name" label="Business name" required maxLength={120} defaultValue={v.name} autoComplete="organization" />
      <fieldset>
        <legend className="font-medium">Industry</legend>
        <div className="mt-2 divide-y divide-line border-y border-line">
          {industries.map((i) => (
            <label key={i.slug} className={`flex min-h-12 items-center gap-3 ${i.is_ready ? "" : "text-muted"}`}>
              <input type="radio" name="industry" value={i.slug} disabled={!i.is_ready} defaultChecked={i.slug === chosen} className="size-4 accent-green" />
              {i.name}{!i.is_ready && " (not built yet)"}
            </label>
          ))}
        </div>
      </fieldset>
      <Field name="location" label="Location" required maxLength={160} defaultValue={v.location} placeholder="Madikeri, Coorg, Karnataka" />
      <Field name="facts" label="What you offer" rows={7} required minLength={40} maxLength={1500} defaultValue={v.facts}
        hint="Rooms, prices, what is included, conditions, and what is nearby. Only write what is true today."
        placeholder="Three rooms in our family home. ₹3,500 a night for two, breakfast included. Two-night minimum on weekends." />
      <Field name="contact" label="How guests book or ask" required maxLength={300} defaultValue={v.contact} placeholder="WhatsApp message to the number on our profile" />
      <Field name="voice" label="Brand voice (optional)" rows={3} maxLength={400} defaultValue={v.voice}
        hint="How you talk to guests, in your own words." placeholder="Warm and plain. We sound like the family who runs the place." />
      <p className="text-[0.9375rem] text-muted">
        These details are sent to Google Gemini, or to Groq as a backup. On Gemini’s free tier, Google may use them to improve its products, so leave out guest names, phone numbers and anything private.
      </p>
      <FormMessage {...state} />
      <Submit busy="Saving">Save details</Submit>
    </form>
  );
}
