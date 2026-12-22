"use client";

import { useActionState } from "react";
import { signIn } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

export function LoginForm({ signup }: { signup: boolean }) {
  const [state, action] = useActionState(signIn, {});
  return (
    <form action={action} className="mt-6 space-y-5">
      <input type="hidden" name="mode" value={signup ? "signup" : "signin"} />
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      <Field name="password" label="Password" type="password" required minLength={signup ? 8 : undefined}
        hint={signup ? "At least 8 characters" : undefined} autoComplete={signup ? "new-password" : "current-password"} />
      <FormMessage {...state} />
      <Submit busy={signup ? "Creating account" : "Signing in"}>{signup ? "Create account" : "Sign in"}</Submit>
    </form>
  );
}
