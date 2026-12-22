"use client";

import { useActionState } from "react";
import { startRun } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

export function GoalForm() {
  const [state, action] = useActionState(startRun, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="mt-6 space-y-5">
      <Field name="goal" label="Your goal" rows={3} required minLength={10} maxLength={500} defaultValue={v.goal} placeholder="Plan Diwali week for my homestay" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="post_from" label="First posting day" type="date" required defaultValue={v.post_from} />
        <Field name="post_until" label="Last posting day" type="date" required defaultValue={v.post_until} />
      </div>
      <p className="text-[0.9375rem] text-muted">Choose up to 31 days. If your goal depends on a festival or event, write its date in the goal.</p>
      <FormMessage {...state} />
      <Submit busy="Starting">Start the run</Submit>
    </form>
  );
}
