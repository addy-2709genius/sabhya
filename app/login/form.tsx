"use client";

import { useActionState } from "react";
import { signIn } from "@/app/actions";
import { Field, FormMessage, Submit } from "@/components/form";

const WORDS = { signin: ["Log in", "Logging in"], signup: ["Create account", "Creating account"], forgot: ["Send the link", "Sending"] } as const;
export type Mode = keyof typeof WORDS;

export function LoginForm({ mode }: { mode: Mode }) {
  const [state, action] = useActionState(signIn, {});
  return (
    <form action={action} className="mt-8 space-y-5">
      <input type="hidden" name="mode" value={mode} />
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      {mode !== "forgot" && (
        <Field name="password" label="Password" type="password" required minLength={mode === "signup" ? 8 : undefined}
          hint={mode === "signup" ? "At least 8 characters" : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
      )}
      <FormMessage {...state} />
      <Submit busy={WORDS[mode][1]} className="w-full">{WORDS[mode][0]}</Submit>
    </form>
  );
}
