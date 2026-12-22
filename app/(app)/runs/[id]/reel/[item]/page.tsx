import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadStudio } from "@/lib/studio";
import { getUserId } from "@/lib/supabase/server";
import { ReelMaker } from "./maker";

export const metadata: Metadata = { title: "Reel" };

export default async function ReelPage({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item } = await params;
  if (!(await getUserId())) redirect("/login");
  const studio = await loadStudio(item);
  if (!studio?.reel || studio.run_id !== id) notFound();
  return <ReelMaker studio={studio} first={studio.reel} />;
}
