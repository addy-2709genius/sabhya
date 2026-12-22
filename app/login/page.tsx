import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountFrame } from "@/components/account-frame";
import { Notice } from "@/components/ui";
import { supabaseReady } from "@/lib/env";
import { getUserId } from "@/lib/supabase/server";
import { LoginForm, type Mode } from "./form";

export const metadata: Metadata = { title: "Log in" };

const TITLE: Record<Mode, [string, string?]> = {
  signin: ["Welcome back"],
  signup: ["Create your Sabha", "Start with an email and a password. Your business details come next."],
  forgot: ["Choose a new password", "We will email you a link that lets you set one."],
};

export default async function Login({ searchParams }: { searchParams: Promise<{ mode?: string; link?: string }> }) {
  const q = await searchParams;
  const mode: Mode = q.mode === "signup" || q.mode === "forgot" ? q.mode : "signin";
  if (supabaseReady() && (await getUserId())) redirect("/home");
  return (
    <AccountFrame title={TITLE[mode][0]} intro={TITLE[mode][1]}>
      {q.link === "expired" && <div className="mt-6"><Notice tone="alert">That link has expired, was already used, or was opened in another browser. Log in, or ask for a new link.</Notice></div>}
      <LoginForm key={mode} mode={mode} />
      <p className="mt-8 flex flex-wrap gap-x-6 text-muted">
        {mode !== "signup" && <Link className="link min-h-11 content-center text-ink" href="/login?mode=signup">Create an account</Link>}
        {mode !== "signin" && <Link className="link min-h-11 content-center text-ink" href="/login">Log in instead</Link>}
        {mode === "signin" && <Link className="link min-h-11 content-center text-ink" href="/login?mode=forgot">Forgot your password?</Link>}
      </p>
    </AccountFrame>
  );
}
