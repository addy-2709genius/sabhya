import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadSnapshot } from "@/lib/runs";
import { LiveRoom } from "./room";

export const metadata: Metadata = { title: "Live room" };

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const snapshot = await loadSnapshot((await params).id);
  if (!snapshot) notFound();
  return <LiveRoom initial={snapshot} />;
}
