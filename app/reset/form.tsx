"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

export function ResetForm() {
  const [state, action] = useActionState(changePassword, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      <Field name="password" label="New password" type="password" required minLength={8} hint="At least 8 characters" autoComplete="new-password" />
      <Field name="again" label="Type it again" type="password" required minLength={8} autoComplete="new-password" />
      <FormMessage {...state} />
      <Submit busy="Saving" className="w-full">Save password</Submit>
    </form>
  );
}
