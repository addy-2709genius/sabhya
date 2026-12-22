import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, Page, PageHead } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { requireBrand, userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Campaigns" };
const STATUS: Record<string, string> = { running: "Agents have not finished", paused: "Paused", completed: "Drafts ready" };
type Row = { id: string; goal: string; status: string; epoch: number; post_from: string; post_until: string; content_items: { status: string; epoch: number }[] };

export default async function Campaigns() {
  if (!(await requireBrand())) redirect("/start");
  const { data, error } = await (await userClient()).from("runs").select("id, goal, status, epoch, post_from, post_until, content_items(status, epoch)").order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  const runs = data as unknown as Row[];
  return (
    <Page width="max-w-4xl">
      <PageHead title="Campaigns" action={<Link href="/campaigns/new" className="btn btn-main">New campaign</Link>}>Each campaign is one goal, planned and written by your agents.</PageHead>
      <div className="mt-8">
        {runs.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {runs.map((r) => {
              const items = r.content_items.filter((i) => i.epoch === r.epoch);
              const approved = items.filter((i) => i.status === "approved").length;
              return (
                <li key={r.id}>
                  <Link href={`/runs/${r.id}`} className="block py-5 transition-colors hover:text-green sm:flex sm:items-baseline sm:justify-between sm:gap-8">
                    <span className="block min-w-0 break-words font-medium">{r.goal}<span className="small block font-normal text-muted">Posting {formatDate(r.post_from)} to {formatDate(r.post_until, true)}</span></span>
                    <span className="small block shrink-0 text-muted">{STATUS[r.status]}{r.status === "completed" && items.length > 0 && `, ${approved} of ${items.length} approved`}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="No campaigns yet" href="/campaigns/new" action="Plan the first one">Say what you want to achieve. The agents plan it, write the drafts and wait for you to approve them.</Empty>
        )}
      </div>
    </Page>
  );
}
