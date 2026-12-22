import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadStudio } from "@/lib/studio";
import { getUserId } from "@/lib/supabase/server";
import { Editor } from "./editor";

export const metadata: Metadata = { title: "Design" };

export default async function DesignPage({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item } = await params;
  if (!(await getUserId())) redirect("/login");
  const studio = await loadStudio(item);
  if (!studio || studio.run_id !== id) notFound();
  if (studio.format === "reel_script") redirect(`/runs/${id}/reel/${item}`);
  return <Editor studio={studio} />;
}
