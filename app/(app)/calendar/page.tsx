import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, heading, parseView, shift, today, toIndia, toInstant, visibleDays } from "@/lib/calendar";
import { formatDate } from "@/lib/dates";
import type { Body } from "@/lib/engine/types";
import { requireBrand, userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar" };

type Row = { id: string; run_id: string; epoch: number; format: string; status: string; body: Body; suggested_date: string | null; suggested_time: string | null; runs: { epoch: number } | null };
type Entry = { id: string; href: string; date: string; time: string | null; idea: string | null; title: string; format: string; status: string };
const FIELDS = "id, run_id, epoch, format, status, body, suggested_date, suggested_time, runs(epoch)";
const FORMAT: Record<string, string> = { post: "Post", carousel: "Carousel", reel_script: "Reel" };
const STATUS: Record<string, string> = { approved: "Approved", needs_changes: "Needs a change" };

async function load(from: string, until: string): Promise<Entry[]> {
  const db = await userClient();
  const [events, suggested] = await Promise.all([
    db.from("calendar_events").select(`scheduled_for, content_items(${FIELDS})`).gte("scheduled_for", toInstant(from, "00:00")).lt("scheduled_for", toInstant(addDays(until, 1), "00:00")),
    db.from("content_items").select(`${FIELDS}, calendar_events(id)`).gte("suggested_date", from).lte("suggested_date", until).neq("status", "rejected"),
  ]);
  if (events.error) throw new Error(events.error.message);
  if (suggested.error) throw new Error(suggested.error.message);
  const entry = (r: Row, date: string, time: string | null): Entry => ({
    id: r.id, href: `/runs/${r.run_id}#draft-${r.id}`, date, time, idea: r.suggested_time, title: r.body.title, format: FORMAT[r.format], status: r.status,
  });
  const planned = (events.data as unknown as { scheduled_for: string; content_items: Row }[]).map((e) => {
    const t = toIndia(e.scheduled_for);
    return entry(e.content_items, t.date, t.time);
  });
  // A date the agents suggested shows until the owner sets a real one. Work replaced by a new direction is left out.
  const open = (suggested.data as unknown as (Row & { calendar_events: { id: string } | { id: string }[] | null })[])
    .filter((r) => (Array.isArray(r.calendar_events) ? !r.calendar_events.length : !r.calendar_events) && r.epoch === r.runs?.epoch)
    .map((r) => entry(r, r.suggested_date!, null));
  return [...planned, ...open].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}

function Item({ e }: { e: Entry }) {
  return (
    <Link href={e.href} className={`block break-words rounded border px-2 py-1.5 text-sm leading-snug hover:border-green ${e.time ? "border-line bg-green-soft" : "border-dashed border-[#a5a89d] bg-surface"}`}>
      <span className="font-medium">{e.title}</span>
      <span className="block text-muted">{e.format}, {e.time ?? (e.idea ? `suggested ${e.idea}` : "suggested day")}{STATUS[e.status] && `. ${STATUS[e.status]}`}</span>
    </Link>
  );
}

export default async function Calendar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requireBrand())) redirect("/setup");
  const q = await searchParams;
  const { view, date } = parseView(q.view, q.date);
  const days = visibleDays(view, date);
  const entries = await load(days[0], days.at(-1)!);
  const now = today();
  const on = (d: string) => entries.filter((e) => e.date === d);
  const url = (v: string, d: string) => `/calendar?view=${v}&date=${d}`;
  const inView = (d: string) => view === "week" || d.slice(0, 7) === date.slice(0, 7);
  const busyDays = days.filter((d) => on(d).length);

  return (
    <main className="mx-auto max-w-[88rem] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>{heading(view, date)}</h1>
        <nav aria-label="Calendar" className="flex flex-wrap gap-3">
          <Link className="btn" href={url(view, shift(view, date, -1))}>Previous</Link>
          <Link className="btn" href={url(view, now)}>Today</Link>
          <Link className="btn" href={url(view, shift(view, date, 1))}>Next</Link>
          <Link className={`btn ${view === "month" ? "border-green text-green" : ""}`} aria-current={view === "month" ? "true" : undefined} href={url("month", date)}>Month</Link>
          <Link className={`btn ${view === "week" ? "border-green text-green" : ""}`} aria-current={view === "week" ? "true" : undefined} href={url("week", date)}>Week</Link>
        </nav>
      </div>
      <p className="mt-3 text-[0.9375rem] text-muted">Times are in India time. A dashed border means the agents suggested it and you have not set a time. They reason from your dates, not from your account’s figures. Sabhya does not post for you.</p>
      {!entries.length && <p className="mt-6 border-t border-line pt-4 text-muted">Nothing is planned for this {view}. Finish a run, then use “Set date” on a draft.</p>}

      {/* Phones get a list, because seven columns do not fit. */}
      <ul className={`mt-6 divide-y divide-line border-y border-line ${busyDays.length ? "md:hidden" : "hidden"}`}>
        {busyDays.map((d) => (
          <li key={d} className="py-4">
            <h2 className={d === now ? "text-green" : ""}>{formatDate(d)}{d === now && ", today"}</h2>
            <div className="mt-2 space-y-2">{on(d).map((e) => <Item key={e.id} e={e} />)}</div>
          </li>
        ))}
      </ul>
      <div className="mt-6 hidden md:block">
        <div aria-hidden className="grid grid-cols-7 text-[0.9375rem] text-muted">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <p key={d} className="px-2 pb-1">{d}</p>)}
        </div>
        <ol className="grid grid-cols-7 border-l border-t border-line">
          {days.map((d) => (
            <li key={d} className={`min-w-0 border-b border-r border-line p-2 ${view === "week" ? "min-h-80" : "min-h-28"}`}>
              <p className={`text-[0.9375rem] tabular-nums ${d === now ? "font-semibold text-green" : inView(d) ? "" : "text-muted"}`}>
                <span className="sr-only">{formatDate(d, true)}{d === now && ", today"}</span>
                <span aria-hidden>{Number(d.slice(8))}{d === now && " Today"}</span>
              </p>
              <div className="mt-1 space-y-1.5">{on(d).map((e) => <Item key={e.id} e={e} />)}</div>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
