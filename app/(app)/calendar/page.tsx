import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, Page } from "@/components/ui";
import { heading, parseView, shift, today, visibleDays } from "@/lib/calendar";
import { planned } from "@/lib/planned";
import { requireBrand } from "@/lib/supabase/server";
import { Board } from "./board";

export const metadata: Metadata = { title: "Calendar" };

export default async function Calendar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await requireBrand())) redirect("/start");
  const q = await searchParams;
  const { view, date } = parseView(q.view, q.date);
  const days = visibleDays(view, date);
  const entries = await planned(days[0], days.at(-1)!);
  const now = today();
  const url = (v: string, d: string) => `/calendar?view=${v}&date=${d}`;
  return (
    <Page width="max-w-[88rem]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>{heading(view, date)}</h1>
        <nav aria-label="Calendar" className="flex flex-wrap gap-3">
          <Link className="btn" href={url(view, shift(view, date, -1))}>Previous</Link>
          <Link className="btn" href={url(view, now)}>Today</Link>
          <Link className="btn" href={url(view, shift(view, date, 1))}>Next</Link>
          <Link className={`btn ${view === "month" ? "btn-on" : ""}`} aria-current={view === "month" ? "true" : undefined} href={url("month", date)}>Month</Link>
          <Link className={`btn ${view === "week" ? "btn-on" : ""}`} aria-current={view === "week" ? "true" : undefined} href={url("week", date)}>Week</Link>
        </nav>
      </div>
      <p className="mt-5 rounded-lg bg-green-soft px-4 py-3"><span className="font-medium">Sabhya never posts for you.</span> This is your plan. Post each one yourself, then mark it as posted here.</p>
      <p className="small mt-3 text-muted">Times are in India time. A dashed border means the agents suggested the day and you have not set it yet. They reason from your dates, not from your account’s figures.</p>
      {entries.length ? (
        <Board key={`${view}${days[0]}`} entries={entries} days={days} now={now} month={view === "month" ? date.slice(0, 7) : null} />
      ) : (
        <div className="mt-8"><Empty title={`Nothing planned for this ${view}`} href="/campaigns" action="Open campaigns">Finish a campaign, then set a date on a draft. It will show here.</Empty></div>
      )}
    </Page>
  );
}
