import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Page } from "@/components/ui";
import { listMedia } from "@/lib/media-store";
import { requireBrand } from "@/lib/supabase/server";
import { MediaCorner } from "./corner";

export const metadata: Metadata = { title: "Media Corner" };

export default async function MediaPage() {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  return <Page width="max-w-6xl"><MediaCorner initial={await listMedia(brand.workspace_id)} /></Page>;
}
