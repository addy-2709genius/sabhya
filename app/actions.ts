"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { daysBetween, isDate, MAX_WINDOW_DAYS } from "@/lib/dates";
import { loadFacts } from "@/lib/brand";
import { agentFacts, readProfile } from "@/lib/profile";
import { LIMITS } from "@/lib/engine/plan";
import { supabaseReady } from "@/lib/env";
import { adminClient, getUserId, requireBrand, userClient } from "@/lib/supabase/server";

export type FormState = { error?: string; notice?: string; values?: Record<string, string> };

const read = (form: FormData) => Object.fromEntries([...form].filter(([k, v]) => typeof v === "string" && !k.startsWith("$"))) as Record<string, string>;

/** Supabase's own error codes, in words that say what to do. */
function authError(e: { code?: string; message: string }) {
  if (e.code === "over_email_send_rate_limit") return "Too many emails were sent in the last hour. Wait an hour, then try again.";
  if (e.code === "email_address_not_authorized") return "This site cannot send email to that address yet. The person who runs it needs to add an email service in Supabase.";
  if (e.code === "email_address_invalid") return "That email address was not accepted. Check it, or use another one.";
  if (e.code === "signup_disabled") return "New accounts are closed on this site for now.";
  if (e.code === "weak_password") return "Choose a harder password. Use at least 8 characters, and avoid common words.";
  if (e.code === "same_password") return "That is your current password. Choose a new one.";
  if (e.code === "email_not_confirmed") return "Confirm your email first, using the link we sent.";
  if (e.code === "invalid_credentials") return "That email and password do not match.";
  if (e.code === "over_request_rate_limit") return "Too many tries. Wait a few minutes, then try again.";
  return "That did not work. Try again in a few minutes.";
}

/** Where the links in emails come back to. Supabase refuses any address that is not in its Redirect URLs. */
async function siteUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseReady()) return { error: "Supabase is not connected yet. Fill in .env.local and restart the app." };
  const { email = "", password = "", mode } = read(form);
  const values = { email };
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email address.", values };
  const auth = (await userClient()).auth;

  if (mode === "forgot") {
    const { error } = await auth.resetPasswordForEmail(email, { redirectTo: `${await siteUrl()}/auth/confirm?next=/reset` });
    if (error) return { error: authError(error), values };
    // The same words whether or not the account exists, so nobody can test which emails have one.
    return { notice: "If that email has an account, a link to choose a new password is on its way. Open it in this browser." };
  }
  if (mode === "signup") {
    if (password.length < 8) return { error: "Use a password of at least 8 characters.", values };
    const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: `${await siteUrl()}/auth/confirm?next=/start` } });
    if (error) return { error: authError(error), values };
    if (!data.session) return { notice: "Check your email for a confirmation link. Open it in this browser to continue." };
    redirect("/start");
  }
  const { error } = await auth.signInWithPassword({ email, password });
  if (error) return { error: authError(error), values };
  redirect("/home");
}

export async function signOut() {
  await (await userClient()).auth.signOut();
  redirect("/");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const { password = "", again = "" } = read(form);
  if (!(await getUserId())) return { error: "This link has expired. Ask for a new one." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  if (password !== again) return { error: "The two passwords are different. Type them again." };
  const { error } = await (await userClient()).auth.updateUser({ password });
  if (error) return { error: authError(error) };
  redirect("/home");
}

const Sabha = z.object({
  name: z.string().trim().min(1, "Enter your business name.").max(120, "Keep the name under 120 characters."),
  industry: z.string().min(1, "Choose the kind of business you run."),
});

export async function createSabha(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getUserId())) redirect("/login");
  const values = read(form);
  const p = Sabha.safeParse({ name: values.name ?? "", industry: values.industry ?? "" });
  if (!p.success) return { error: p.error.issues[0].message, values };
  const { error } = await (await userClient()).rpc("create_sabha", { p_name: p.data.name, p_industry: p.data.industry });
  if (error) return { error: "Your Sabha could not be created. Try again.", values };
  redirect("/business/details");
}

const Goal = z
  .object({
    goal: z.string().trim().min(10, "Describe the goal in a few more words.").max(500, "Keep the goal under 500 characters."),
    post_from: z.string().refine(isDate, "Choose the first posting day."),
    post_until: z.string().refine(isDate, "Choose the last posting day."),
    mode: z.enum(["quick", "full"], "Choose how many drafts you want."),
    channels: z.array(z.string()).min(1, "Choose at least one place to post."),
    formats: z.array(z.string()).min(1, "Choose at least one thing to make."),
    media_ids: z.array(z.uuid()).max(12, "Choose up to 12 photos."),
    language: z.string().trim().max(40, "Keep the language name under 40 characters."),
  })
  .refine((v) => v.post_until >= v.post_from, "The last posting day must be on or after the first.")
  .refine((v) => daysBetween(v.post_from, v.post_until) <= MAX_WINDOW_DAYS, `Choose a window of ${MAX_WINDOW_DAYS} days or less.`);

export async function startRun(_: FormState, form: FormData): Promise<FormState> {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  const values = read(form);
  const ticked = (name: string, options: string[]) => options.filter((o) => values[`${name}_${o}`]);
  const p = Goal.safeParse({
    ...values,
    channels: ticked("channel", ["instagram", "facebook", "linkedin"]),
    formats: ticked("format", ["post", "carousel", "reel_script"]),
    media_ids: (values.photos ?? "").split(",").filter(Boolean),
    language: values.mode === "full" ? (values.language ?? "") : "",
  });
  if (!p.success) return { error: p.error.issues[0].message, values };
  if (p.data.media_ids.length) {
    // Read as the signed-in user, so nobody can attach another company's photo.
    const own = await (await userClient()).from("media").select("id").eq("workspace_id", brand.workspace_id).eq("kind", "image").in("id", p.data.media_ids);
    if (own.error || own.data.length !== new Set(p.data.media_ids).size) return { error: "One of the photos is no longer in Media Corner. Choose the photos again.", values };
  }
  const { facts, location, contact } = agentFacts(await loadFacts(brand.workspace_id));
  if (!facts) return { error: "The agents have no confirmed facts to work with. Open Business, then confirm at least one.", values };
  const voice = readProfile(brand.profile).voice;
  const { data, error } = await adminClient()
    .from("runs")
    .insert({ workspace_id: brand.workspace_id, created_by: await getUserId(), ...p.data, ...LIMITS[p.data.mode], brand_snapshot: { name: brand.name, industry_slug: brand.industry_slug, location, facts, contact, voice } })
    .select("id")
    .single();
  if (error) return { error: "The campaign could not be started. Try again.", values };
  redirect(`/runs/${data.id}`);
}
