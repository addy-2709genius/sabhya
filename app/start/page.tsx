import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountFrame } from "@/components/account-frame";
import { requireBrand, userClient } from "@/lib/supabase/server";
import { StartForm } from "./form";

export const metadata: Metadata = { title: "Create your Sabha" };
const ORDER = ["hospitality", "restaurant", "retail", "clinic", "education", "property", "agency", "other"];

export default async function Start() {
  if (await requireBrand()) redirect("/home");
  const { data, error } = await (await userClient()).from("industries").select("slug, name").eq("is_ready", true);
  if (error) throw new Error(error.message);
  const industries = data.toSorted((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug));
  return (
    <AccountFrame wide title="Create your Sabha" intro="A sabha is a council. Yours will plan and write for one business, using only what you tell it.">
      {industries.length ? <StartForm industries={industries} /> : <p role="alert" className="mt-8 border-l-2 border-alert pl-3 text-alert">The database has no industries yet. Run “npm run db:seed”, then reload this page.</p>}
    </AccountFrame>
  );
}
