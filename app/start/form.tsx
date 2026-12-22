"use client";

import { useActionState } from "react";
import { createSabha } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

export function StartForm({ industries }: { industries: { slug: string; name: string }[] }) {
  const [state, action] = useActionState(createSabha, {});
  return (
    <form action={action} className="mt-8 space-y-8">
      <Field name="name" label="What is your business called?" required maxLength={120} autoComplete="organization" defaultValue={state.values?.name} />
      <fieldset>
        <legend className="font-medium">What kind of business is it?</legend>
        <p className="small text-muted">This decides which questions you get and which agents join your Sabha.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {industries.map((i) => (
            <label key={i.slug} className="flex min-h-13 items-center gap-3 rounded-lg border border-edge bg-surface px-4 transition-colors has-checked:border-green has-checked:bg-green-soft">
              <input type="radio" name="industry" value={i.slug} required defaultChecked={state.values?.industry === i.slug} className="size-4 accent-green" />{i.name}
            </label>
          ))}
        </div>
      </fieldset>
      <FormMessage {...state} />
      <Submit busy="Creating">Create your Sabha</Submit>
    </form>
  );
}
