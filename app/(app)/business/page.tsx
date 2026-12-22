import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice, Page, PageHead, Progress } from "@/components/ui";
import { loadFacts } from "@/lib/brand";
import { listMedia } from "@/lib/media-store";
import { agentFacts, doneSteps, percentDone, readProfile, stepsFor } from "@/lib/profile";
import { requireBrand } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Business" };

export default async function Business() {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  const [facts, media] = await Promise.all([loadFacts(brand.workspace_id), listMedia(brand.workspace_id)]);
  const done = doneSteps(readProfile(brand.profile), brand.industry_slug, { photos: media.filter((m) => m.kind === "image" && m.album !== "logo").length, facts });
  const percent = percentDone(brand.industry_slug, done);
  const waiting = facts.filter((f) => !f.confirmed_at).length;
  const { left } = agentFacts(facts);
  return (
    <Page width="max-w-3xl">
      <PageHead title={brand.name}>What you tell Sabhya about the business. You can skip any part and come back to it. Changes apply to new campaigns.</PageHead>
      <div className="mt-8"><p className="mb-2 font-medium">{percent}% complete</p><Progress value={percent} label="Profile complete" /></div>
      <div className="mt-6 space-y-3">
        {waiting > 0 && <Notice>{waiting === 1 ? "1 fact is" : `${waiting} facts are`} waiting for you. Agents cannot use {waiting === 1 ? "it" : "them"} yet. <Link href="/business/review" className="link font-medium">Check and confirm</Link></Notice>}
        {left.length > 0 && <Notice>Agents can only hold so much at once, so {left.length} confirmed {left.length === 1 ? "fact is" : "facts are"} left out. <Link href="/business/review" className="link font-medium">See which</Link></Notice>}
      </div>
      <ol className="mt-8 divide-y divide-line border-y border-line">
        {stepsFor(brand.industry_slug).map((s) => (
          <li key={s.key}>
            <Link href={`/business/${s.key}`} className="group flex items-center gap-5 py-5">
              <span aria-hidden className={`size-4 shrink-0 rounded-full border border-green ${done[s.key] ? "bg-green" : ""}`} />
              <span className="min-w-0 flex-1"><span className="block text-lg font-medium group-hover:text-green">{s.title}</span><span className="small block text-muted">{s.why}</span></span>
              <span className="small link shrink-0">{done[s.key] ? "Edit" : "Add"}</span>
            </Link>
          </li>
        ))}
      </ol>
    </Page>
  );
}
