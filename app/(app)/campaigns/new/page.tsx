import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice, Page, PageHead } from "@/components/ui";
import { loadFacts } from "@/lib/brand";
import { addDays, today } from "@/lib/calendar";
import { listMedia } from "@/lib/media-store";
import { requireBrand, userClient } from "@/lib/supabase/server";
import { CampaignForm } from "./form";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaign() {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  const [facts, media, agents] = await Promise.all([loadFacts(brand.workspace_id), listMedia(brand.workspace_id), (await userClient()).from("agents").select("*", { count: "exact", head: true })]);
  const now = today();
  return (
    <Page width="max-w-3xl">
      <PageHead title="What do you want to achieve?">Say it the way you would to a colleague. Your agents plan the posts around it.</PageHead>
      <div className="mt-8">
        {!agents.count ? (
          <Notice tone="alert">The database has no agents yet. Run “npm run db:seed”, then reload this page.</Notice>
        ) : !facts.some((f) => f.confirmed_at) ? (
          <Notice tone="alert">Agents work only from facts you have confirmed, and there are none yet. <Link href="/business/review" className="link">Confirm your facts</Link> first.</Notice>
        ) : (
          <CampaignForm media={media.filter((m) => m.kind === "image" && m.album !== "logo")} from={now} until={addDays(now, 13)} stays={brand.industry_slug === "hospitality"} />
        )}
      </div>
    </Page>
  );
}
