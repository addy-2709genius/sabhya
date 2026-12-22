"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { daysBetween, isDate, MAX_WINDOW_DAYS } from "@/lib/dates";
import { LIMITS } from "@/lib/engine/select";
import { supabaseReady } from "@/lib/env";
import { adminClient, getUserId, requireBrand, userClient } from "@/lib/supabase/server";

export type FormState = { error?: string; notice?: string; values?: Record<string, string> };

const read = (form: FormData) => Object.fromEntries([...form].filter(([k, v]) => typeof v === "string" && !k.startsWith("$"))) as Record<string, string>;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseReady()) return { error: "Supabase is not connected yet. Fill in .env.local and restart the app." };
  const { email = "", password = "", mode } = read(form);
  const values = { email };
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email address.", values };
  const auth = (await userClient()).auth;

  if (mode === "signup") {
    if (password.length < 8) return { error: "Use a password of at least 8 characters.", values };
    const { data, error } = await auth.signUp({ email, password });
    if (error) return { error: error.message, values };
    if (!data.session) return { notice: "Check your email for a confirmation link, then sign in here.", values };
    redirect("/setup");
  }
  const { error } = await auth.signInWithPassword({ email, password });
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirm your email first, using the link we sent." : "That email and password do not match.", values };
  redirect("/home");
}

export async function signOut() {
  await (await userClient()).auth.signOut();
  redirect("/");
}

const Brand = z.object({
  name: z.string().trim().min(1, "Enter your business name.").max(120),
  industry: z.string().min(1, "Choose an industry."),
  location: z.string().trim().min(1, "Enter your location.").max(160),
  facts: z.string().trim().min(40, "Add a little more about the business, at least 40 characters.").max(1500, "Keep the details under 1,500 characters."),
  contact: z.string().trim().min(1, "Say how guests can book or ask a question.").max(300),
  voice: z.string().trim().max(400, "Keep the brand voice under 400 characters."),
});

export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getUserId())) redirect("/login");
  const values = read(form);
  const p = Brand.safeParse(values);
  if (!p.success) return { error: p.error.issues[0].message, values };
  const b = p.data;
  const { error } = await (await userClient()).rpc("save_brand", {
    p_name: b.name, p_industry: b.industry, p_location: b.location, p_facts: b.facts, p_contact: b.contact, p_voice: b.voice,
  });
  if (error) return { error: "Your details could not be saved. Try again.", values };
  redirect("/home");
}

const Goal = z
  .object({
    goal: z.string().trim().min(10, "Describe the goal in a few more words.").max(500, "Keep the goal under 500 characters."),
    post_from: z.string().refine(isDate, "Choose the first posting day."),
    post_until: z.string().refine(isDate, "Choose the last posting day."),
    mode: z.enum(["quick", "full"], "Choose a quick or a full run."),
    channels: z.array(z.string()).min(1, "Choose at least one place to post."),
    formats: z.array(z.string()).min(1, "Choose at least one thing to make."),
    language: z.string().trim().max(40, "Keep the language name under 40 characters."),
  })
  .refine((v) => v.post_until >= v.post_from, "The last posting day must be on or after the first.")
  .refine((v) => daysBetween(v.post_from, v.post_until) <= MAX_WINDOW_DAYS, `Choose a window of ${MAX_WINDOW_DAYS} days or less.`);

export async function startRun(_: FormState, form: FormData): Promise<FormState> {
  const brand = await requireBrand();
  if (!brand) redirect("/setup");
  const values = read(form);
  const ticked = (name: string, options: string[]) => options.filter((o) => values[`${name}_${o}`]);
  const p = Goal.safeParse({
    ...values,
    channels: ticked("channel", ["instagram", "facebook", "linkedin"]),
    formats: ticked("format", ["post", "carousel", "reel_script"]),
    language: values.mode === "full" ? (values.language ?? "") : "",
  });
  if (!p.success) return { error: p.error.issues[0].message, values };
  const { name, industry_slug, location, facts, contact, voice } = brand;
  const { data, error } = await adminClient()
    .from("runs")
    .insert({ workspace_id: brand.workspace_id, created_by: await getUserId(), ...p.data, ...LIMITS[p.data.mode], brand_snapshot: { name, industry_slug, location, facts, contact, voice } })
    .select("id")
    .single();
  if (error) return { error: "The run could not be started. Try again.", values };
  redirect(`/runs/${data.id}`);
}
