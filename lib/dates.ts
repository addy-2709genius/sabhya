const DAY = 86_400_000;
export const MAX_WINDOW_DAYS = 31;

export function isDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function daysBetween(from: string, until: string) {
  return Math.round((Date.parse(until) - Date.parse(from)) / DAY) + 1;
}

export function windowDays(from: string, until: string) {
  return Array.from({ length: daysBetween(from, until) }, (_, i) => new Date(Date.parse(from) + i * DAY).toISOString().slice(0, 10));
}

export function formatDate(iso: string, withYear = false) {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}
