import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Page, PageHead, Progress } from "@/components/ui";
import { loadFacts } from "@/lib/brand";
import { addDays, today } from "@/lib/calendar";
import { canDecide } from "@/lib/can-decide";
import { formatDate } from "@/lib/dates";
import type { Body, Format } from "@/lib/engine/types";
import { listMedia } from "@/lib/media-store";
import { planned } from "@/lib/planned";
import { doneSteps, percentDone, readProfile, stepsFor } from "@/lib/profile";
import { requireBrand, userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

const FORMAT: Record<Format, string> = { post: "Post", carousel: "Carousel", reel_script: "Reel" };
type Run = { id: string; goal: string; status: string; pause_reason: string | null; epoch: number; content_items: { id: string; epoch: number; format: Format; status: string; body: Body; posted_at: string | null; position: number }[] };

export default async function Dashboard() {
  const brand = await requireBrand();
  if (!brand) redirect("/start");
  const now = today();
  const [facts, media, posts, runs] = await Promise.all([
    loadFacts(brand.workspace_id), listMedia(brand.workspace_id), planned(addDays(now, -14), addDays(now, 60)),
    (await userClient()).from("runs").select("id, goal, status, pause_reason, epoch, content_items(id, epoch, format, status, body, posted_at, position)").order("created_at", { ascending: false }).limit(20),
  ]);
  if (runs.error) throw new Error(runs.error.message);
  const all = runs.data as unknown as Run[];
  const profile = readProfile(brand.profile);
  const done = doneSteps(profile, brand.industry_slug, { photos: media.filter((m) => m.kind === "image" && m.album !== "logo").length, facts });
  const percent = percentDone(brand.industry_slug, done);
  const todo = stepsFor(brand.industry_slug).find((s) => !done[s.key]);
  const waitingFacts = facts.filter((f) => !f.confirmed_at).length;
  const next = posts.filter((p) => p.time && !p.posted && p.status !== "rejected");
  const late = next.filter((p) => p.date < now);
  const soon = next.filter((p) => p.date >= now).slice(0, 5);
  const drafts = all.filter(canDecide).flatMap((r) => r.content_items.filter((i) => i.epoch === r.epoch && !i.posted_at && ["draft", "ready", "needs_changes"].includes(i.status)).sort((a, b) => a.position - b.position).map((i) => ({ ...i, run: r })));
  const unfinished = all.filter((r) => !canDecide(r)).slice(0, 3);

  return (
    <Page>
      <PageHead title={brand.name} action={<Link href="/campaigns/new" className="btn btn-main">New campaign</Link>}>
        {drafts.length ? `${drafts.length === 1 ? "1 draft is" : `${drafts.length} drafts are`} waiting for you.` : all.length ? "Nothing is waiting for you." : "Tell your agents what you want to achieve, and they will start."}
      </PageHead>

      {unfinished.length > 0 && (
        <ul className="mt-8 space-y-2">
          {unfinished.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-green-soft px-5 py-4"><span className="min-w-0 break-words"><span className="font-medium">{r.goal}</span><span className="small block text-muted">{r.status === "paused" ? "Paused, and waiting for you" : "The agents have not finished. They work while the page is open."}</span></span><Link href={`/runs/${r.id}`} className="btn">Continue</Link></li>)}
        </ul>
      )}

      <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-12">
          <section aria-labelledby="next-h">
            <div className="flex items-baseline justify-between gap-4"><h2 id="next-h">Next posts</h2><Link href="/calendar" className="link small min-h-11 content-center">Open calendar</Link></div>
            <p className="small text-muted">Sabhya never posts for you. Post each one yourself, then mark it as posted.</p>
            {late.length > 0 && <p className="mt-3 border-l-2 border-alert pl-3">{late.length === 1 ? "1 planned post has" : `${late.length} planned posts have`} passed. <Link href={`/calendar?view=week&date=${late[0].date}`} className="link">Mark as posted, or move</Link></p>}
            {soon.length ? (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {soon.map((p) => (
                  <li key={p.id}><Link href={`/runs/${p.run_id}#draft-${p.id}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-4 py-4 transition-colors hover:text-green"><span className="tabular-nums"><span className="block font-medium">{p.date === now ? "Today" : formatDate(p.date)}</span><span className="small text-muted">{p.time}</span></span><span className="break-words font-medium">{p.title}<span className="small block font-normal text-muted">{FORMAT[p.format]}{p.status !== "approved" && ", not approved yet"}</span></span></Link></li>
                ))}
              </ul>
            ) : <p className="mt-4 border-t border-line pt-4 text-muted">No posts have a date yet. Open a draft and choose “Set date”.</p>}
          </section>

          <section aria-labelledby="drafts-h">
            <h2 id="drafts-h">Drafts waiting for you</h2>
            {drafts.length ? (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {drafts.slice(0, 6).map((d) => (
                  <li key={d.id}><Link href={`/runs/${d.run.id}#draft-${d.id}`} className="flex items-baseline justify-between gap-5 py-4 transition-colors hover:text-green"><span className="min-w-0 break-words font-medium">{d.body.title}<span className="small block font-normal text-muted">{FORMAT[d.format]} for “{d.run.goal}”</span></span><span className={`small shrink-0 ${d.status === "needs_changes" ? "text-alert" : "text-muted"}`}>{d.status === "needs_changes" ? "Needs a change" : "Read and approve"}</span></Link></li>
                ))}
              </ul>
            ) : <p className="mt-4 border-t border-line pt-4 text-muted">New drafts appear here when a campaign finishes.</p>}
            {drafts.length > 6 && <Link href="/campaigns" className="link mt-3 inline-block">See all {drafts.length}</Link>}
          </section>
        </div>

        <section aria-labelledby="profile-h" className="card h-fit">
          <h2 id="profile-h" className="text-xl">Brand profile</h2>
          <p className="mt-3 font-medium">{percent}% complete</p>
          <div className="mt-2"><Progress value={percent} label="Brand profile" /></div>
          <p className="small mt-4 text-muted">{waitingFacts ? `${waitingFacts === 1 ? "1 fact is" : `${waitingFacts} facts are`} waiting for you to confirm. Agents cannot use ${waitingFacts === 1 ? "it" : "them"} yet.` : todo ? `Next: ${todo.title}. ${todo.why}` : "Everything is filled in. Keep prices up to date."}</p>
          <Link href={waitingFacts ? "/business/review" : todo ? `/business/${todo.key}` : "/business"} className="btn mt-4">{waitingFacts ? "Check the facts" : todo ? "Continue" : "Open profile"}</Link>
        </section>
      </div>
    </Page>
  );
}
