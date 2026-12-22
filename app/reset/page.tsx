import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountFrame } from "@/components/account-frame";
import { getUserId } from "@/lib/supabase/server";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "New password" };

export default async function Reset() {
  if (!(await getUserId())) redirect("/login?link=expired");
  return <AccountFrame title="Set a new password"><ResetForm /></AccountFrame>;
}
