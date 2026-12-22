import { formatDate, isDate } from "./dates";

/** All times are India time. India has no daylight saving, so the offset never changes. */
const OFFSET_MIN = 330;
const DAY = 86_400_000;
export type View = "month" | "week";

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => iso(Date.parse(date) + n * DAY);
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export function toInstant(date: string, time: string) {
  return new Date(Date.parse(`${date}T${time}:00Z`) - OFFSET_MIN * 60_000).toISOString();
}

export function toIndia(instant: string) {
  const s = new Date(Date.parse(instant) + OFFSET_MIN * 60_000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

export const today = () => toIndia(new Date().toISOString()).date;

export function parseView(view: unknown, date: unknown): { view: View; date: string } {
  return { view: view === "week" ? "week" : "month", date: typeof date === "string" && isDate(date) ? date : today() };
}

/** Whole weeks, Monday first. A month includes the days that fill its first and last week. */
export function visibleDays(view: View, date: string): string[] {
  const monday = (d: string) => addDays(d, -((new Date(d).getUTCDay() + 6) % 7));
  if (view === "week") return Array.from({ length: 7 }, (_, i) => addDays(monday(date), i));
  const [y, m] = date.split("-").map(Number);
  const start = monday(`${date.slice(0, 7)}-01`);
  const last = iso(Date.UTC(y, m, 0));
  const days: string[] = [];
  for (let d = start; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The date to open when moving one step back or forward. */
export function shift(view: View, date: string, by: 1 | -1) {
  if (view === "week") return addDays(date, 7 * by);
  const [y, m] = date.split("-").map(Number);
  return iso(Date.UTC(y, m - 1 + by, 1));
}

export function heading(view: View, date: string) {
  if (view === "month") return new Date(date).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const days = visibleDays("week", date);
  return `${formatDate(days[0])} to ${formatDate(days[6], true)}`;
}
