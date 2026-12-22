import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Page } from "@/components/ui";
import { loadFacts } from "@/lib/brand";
import { listMedia } from "@/lib/media-store";
import { agentFacts, doneSteps, percentDone, readProfile, stepsFor } from "@/lib/profile";
import { requireBrand, userClient } from "@/lib/supabase/server";
import { Review } from "./review";
import { StepForm } from "./step-form";

export const metadata: Metadata = { title: "Business" };

export default async function BusinessStep({ params }: { params: Promise<{ step: string }> }) {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  const steps = stepsFor(brand.industry_slug);
  const { step } = await params;
  const index = steps.findIndex((s) => s.key === step);
  if (index < 0) notFound();
  const [facts, media, industries] = await Promise.all([
    loadFacts(brand.workspace_id), listMedia(brand.workspace_id), (await userClient()).from("industries").select("slug, name").eq("is_ready", true).order("name"),
  ]);
  if (industries.error) throw new Error(industries.error.message);
  const profile = readProfile(brand.profile);
  const percent = percentDone(brand.industry_slug, doneSteps(profile, brand.industry_slug, { photos: media.filter((m) => m.kind === "image" && m.album !== "logo").length, facts }));
  const nav = { steps, index, percent };
  return (
    <Page width="max-w-3xl">
      {step === "review"
        ? <Review nav={nav} facts={facts} left={agentFacts(facts).left} documents={media.filter((m) => m.kind === "pdf")} />
        : <StepForm key={step} nav={nav} name={brand.name} industry={brand.industry_slug} industries={industries.data} profile={profile} media={media} />}
    </Page>
  );
}
