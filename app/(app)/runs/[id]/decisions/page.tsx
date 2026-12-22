import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toIndia } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import { decisions } from "@/lib/decisions";
import type { Body } from "@/lib/engine/types";
import { Page } from "@/components/ui";
import { loadSnapshot } from "@/lib/runs";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Decision log" };

type Reviewed = { content_versions: { version: number; body: Body }[]; approvals: { id: string; decision: string; note: string | null; version: number; created_at: string }[] };

export default async function DecisionLog({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadSnapshot(id);
  if (!data) notFound();
  const { data: items, error } = await (await userClient())
    .from("content_items").select("content_versions(version, body), approvals(id, decision, note, version, created_at)").eq("run_id", id);
  if (error) throw new Error(error.message);
  const log = decisions({
    steps: data.steps,
    agents: data.agents,
    redirects: data.messages.filter((m) => m.kind === "redirect"),
    approvals: (items as unknown as Reviewed[]).flatMap((i) => i.approvals.map((a) => ({ ...a, title: i.content_versions.find((v) => v.version === a.version)?.body.title ?? "a draft" }))),
  });
  return (
    <Page width="max-w-3xl">
      <Link href={`/runs/${id}`} className="link inline-flex min-h-11 items-center text-[0.9375rem] text-muted">Back to the run</Link>
      <h1 className="mt-1">Decision log</h1>
      <p className="mt-2 break-words text-muted">What was chosen for “{data.run.goal}”, and why. Reasons are the agents’ own words. Agents marked “by rule” were chosen by the rules in the agents file.</p>
      {log.length ? (
        <ol className="mt-6 divide-y divide-line border-y border-line">
          {log.map((d) => {
            const t = toIndia(d.at);
            return (
              <li key={d.id} className="py-4">
                <p className="text-[0.9375rem] text-muted">{d.who}, {formatDate(t.date)} at {t.time}</p>
                <p className="break-words font-medium">{d.what}</p>
                <p className="break-words">{d.why}</p>
                {d.ai && <p className="mt-1 break-words text-[0.9375rem] text-muted">AI model: {d.ai}</p>}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-6 border-t border-line pt-4 text-muted">No decisions yet. They appear here as the agents finish each step.</p>
      )}
    </Page>
  );
}
