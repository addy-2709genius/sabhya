import "server-only";
import { addDays, toIndia, toInstant } from "./calendar";
import type { Body, Format } from "./engine/types";
import { userClient } from "./supabase/server";

/** Posts with a day, for the calendar and the dashboard. Read as the signed-in user. */
export type Entry = { id: string; run_id: string; date: string; time: string | null; idea: string | null; title: string; format: Format; status: string; posted: boolean };
type Row = { id: string; run_id: string; epoch: number; format: Format; status: string; body: Body; suggested_date: string | null; suggested_time: string | null; posted_at: string | null; runs: { epoch: number } | null };
const FIELDS = "id, run_id, epoch, format, status, body, suggested_date, suggested_time, posted_at, runs(epoch)";

export async function planned(from: string, until: string): Promise<Entry[]> {
  const db = await userClient();
  const [events, suggested] = await Promise.all([
    db.from("calendar_events").select(`scheduled_for, content_items(${FIELDS})`).gte("scheduled_for", toInstant(from, "00:00")).lt("scheduled_for", toInstant(addDays(until, 1), "00:00")),
    db.from("content_items").select(`${FIELDS}, calendar_events(id)`).gte("suggested_date", from).lte("suggested_date", until).neq("status", "rejected"),
  ]);
  if (events.error) throw new Error(events.error.message);
  if (suggested.error) throw new Error(suggested.error.message);
  const entry = (r: Row, date: string, time: string | null): Entry => ({ id: r.id, run_id: r.run_id, date, time, idea: r.suggested_time, title: r.body.title, format: r.format, status: r.status, posted: Boolean(r.posted_at) });
  const set = (events.data as unknown as { scheduled_for: string; content_items: Row }[]).map((e) => {
    const t = toIndia(e.scheduled_for);
    return entry(e.content_items, t.date, t.time);
  });
  // A date the agents suggested shows until the owner sets a real one. Work replaced by a new direction is left out.
  const open = (suggested.data as unknown as (Row & { calendar_events: { id: string } | { id: string }[] | null })[])
    .filter((r) => (Array.isArray(r.calendar_events) ? !r.calendar_events.length : !r.calendar_events) && r.epoch === r.runs?.epoch)
    .map((r) => entry(r, r.suggested_date!, null));
  return [...set, ...open].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}
