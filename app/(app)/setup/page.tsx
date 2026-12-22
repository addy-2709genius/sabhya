import type { Metadata } from "next";
import { requireBrand, userClient } from "@/lib/supabase/server";
import { Page } from "@/components/ui";
import { SetupForm } from "./form";

export const metadata: Metadata = { title: "Business details" };

export default async function Setup() {
  const brand = await requireBrand();
  const { data: industries, error } = await (await userClient()).from("industries").select("slug, name, is_ready").order("is_ready", { ascending: false }).order("name");
  if (error) throw new Error(error.message);
  return (
    <Page width="max-w-2xl">
      <h1>{brand ? "Business details" : "Tell us about your business"}</h1>
      <p className="mt-3 text-muted">
        The agents can only use what you write here. Clear details give better drafts and fewer warnings.
        {brand && " Changes apply to new runs, not to runs you have already started."}
      </p>
      {industries.length ? (
        <SetupForm industries={industries} brand={brand} />
      ) : (
        <p role="alert" className="mt-8 border-l-2 border-alert pl-3 text-alert">The database has no industries yet. Run “npm run db:seed”, then reload this page.</p>
      )}
    </Page>
  );
}
