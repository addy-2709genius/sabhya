import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseReady } from "@/lib/env";
import { getUserId } from "@/lib/supabase/server";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const signup = (await searchParams).mode === "signup";
  if (supabaseReady() && (await getUserId())) redirect("/home");
  return (
    <main className="mx-auto max-w-sm px-4 py-10 sm:py-20">
      <Link href="/" className="flex min-h-11 items-center text-lg font-semibold tracking-tight">Sabhya</Link>
      <h1 className="mt-6">{signup ? "Create an account" : "Sign in"}</h1>
      <LoginForm key={String(signup)} signup={signup} />
      <p className="mt-6 text-muted">
        {signup ? "Already have an account? " : "New here? "}
        <Link className="link text-ink" href={signup ? "/login" : "/login?mode=signup"}>{signup ? "Sign in" : "Create an account"}</Link>
      </p>
    </main>
  );
}
