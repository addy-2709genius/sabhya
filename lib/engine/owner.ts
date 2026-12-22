import { addDays } from "../calendar";
import { formatDate, isDate } from "../dates";
import { bodyText } from "./claims";
import { sameTopic } from "./critic";
import type { Body, Discovery, Issue, Research, Run, Step } from "./types";

/** Questions for the owner, their answers, and what those mean for booking posts. */

export type Question = { text: string; kind: "text" | "yesno" | "date" };
/** Our own rule of thumb, not a measured figure: guests need about two weeks to agree, book and travel. */
export const LEAD_DAYS = 14;
const SKIPPED = "Skipped";
const STAY = "What is the first date you want guests to stay?";
const line = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
type Window = Pick<Run, "post_from" | "post_until">;

/** One saved message holds each question with its answer below it. */
export function formatAnswers(questions: Question[], answers: Record<string, string>) {
  return questions.map((q) => `${q.text}\n${line(answers[q.text] ?? "", 300) || SKIPPED}`).join("\n\n");
}
function parse(notes: string[]) {
  return new Map(notes.flatMap((n) => n.split("\n\n")).map((b) => [b.split("\n")[0], b.split("\n").slice(1).join(" ")] as const));
}
export const asked = (notes: string[]) => [...parse(notes).keys()];
/** Only real answers. A skipped question is never treated as a fact. */
export const answeredText = (notes: string[]) => [...parse(notes)].filter(([, a]) => a && a !== SKIPPED).map(([q, a]) => `${q} ${a}`).join("\n");

/** Gathers the booking dates and open questions from the finished steps, whichever agents asked. */
export function researchFrom(steps: Pick<Step, "stage" | "status" | "output">[]): Research | undefined {
  const found = steps.filter((s) => (s.stage === "discover" || s.stage === "research") && s.status === "done" && s.output).map((s) => s.output as Partial<Discovery & Research>);
  if (!found.length) return undefined;
  const missing: string[] = [];
  for (const q of found.flatMap((o) => o.questions ?? o.missing ?? [])) if (!missing.some((m) => sameTopic(m, q))) missing.push(q);
  return { missing, booking: found.find((o) => o.booking)?.booking };
}

export type Timing = { stayFrom: string; bookBy: string; start: string; late: boolean; windowLate: boolean; roomsFree: boolean };
const freeQuestion = (stayFrom: string) => `Are rooms still free for stays from ${formatDate(stayFrom, true)}? Answer yes only if you have checked.`;

/** Null when the goal is not about bookings or no stay date is known. */
export function bookingTiming(run: Window, research: Research | undefined, notes: string[], today: string): Timing | null {
  if (!research?.booking?.wants_bookings) return null;
  const answers = parse(notes);
  const stayFrom = [research.booking.stay_from, answers.get(STAY) ?? ""].find((d) => isDate(d) && d >= today);
  if (!stayFrom) return null;
  const bookBy = addDays(stayFrom, -LEAD_DAYS);
  const start = run.post_from > today ? run.post_from : today;
  const late = start > bookBy;
  return { stayFrom, bookBy, start, late, windowLate: late && today <= bookBy, roomsFree: /^yes\b/i.test(answers.get(freeQuestion(stayFrom)) ?? "") };
}

/** Questions the owner has neither answered nor skipped. The plan waits for these. */
export function questionsFor(run: Window, research: Research | undefined, notes: string[], today: string): Question[] {
  if (!research) return [];
  const t = bookingTiming(run, research, notes, today);
  const list: Question[] = [];
  if (t?.late) list.push({ text: freeQuestion(t.stayFrom), kind: "yesno" });
  if (!t && research.booking?.wants_bookings) list.push({ text: STAY, kind: "date" });
  for (const m of research.missing.slice(0, 5)) if (line(m, 200)) list.push({ text: line(m, 200), kind: "text" });
  const done = parse(notes);
  return list.filter((q, i) => !done.has(q.text) && list.findIndex((x) => x.text === q.text) === i);
}

/** For the owner. */
export function timingNote(t: Timing | null): string | null {
  if (!t) return null;
  if (!t.late) return `Posts that ask for a booking will go out by ${formatDate(t.bookBy)}, about ${LEAD_DAYS} days before the stay, so guests have time to plan.`;
  const why = `It is late to win bookings for stays from ${formatDate(t.stayFrom)}. Guests usually need about ${LEAD_DAYS} days to plan, which means posting by ${formatDate(t.bookBy)}.`;
  return t.windowLate ? `${why} Your posting days begin after that. You can start a new run with earlier posting days.` : `${why} If rooms are still free, the posts can offer last-minute availability.`;
}

/** For the agents. */
export function timingBlock(t: Timing | null): string {
  if (!t) return "";
  if (!t.late) return `Booking timing: set asks_to_book to true for every item that asks for a booking, and date it on or before ${t.bookBy}. Later items must do another job. This date is for our planning only: it is not a booking deadline, so never mention it in a post.`;
  return t.roomsFree
    ? `Booking timing: it is late for stays from ${t.stayFrom}, and the owner has confirmed rooms are free. Make last-minute availability the main booking message. Do not say how many rooms are left or that they are running out.`
    : `Booking timing: it is late for stays from ${t.stayFrom}, and the owner has not confirmed that rooms are free. Do not say or hint that rooms are free, and do not ask readers to book this stay. Set asks_to_book to false for every item. Invite questions, or show what a stay is like.`;
}

const ASKS = /\b(?:book|booking|bookings|reserve|reservations?|secure your)\b/i;
/** Does this ask for a booking? The words decide, because an agent's own label can be wrong. */
export const asksForBooking = (text: string, label = false) => label || ASKS.test(text);

/** Gives each post its own day where it can, by moving clashes earlier. Works from the last post back, so the plan keeps its order. */
export function spread(dates: (string | null)[], first: string) {
  const used = new Set<string>();
  return dates.toReversed().map((d) => {
    let day = d;
    while (day && used.has(day) && addDays(day, -1) >= first) day = addDays(day, -1);
    if (day && used.has(day)) day = d;
    if (day) used.add(day);
    return day;
  }).toReversed();
}

export function fitDate(date: string, asksToBook: boolean, t: Timing | null) {
  if (!t || !asksToBook) return date;
  const lastDay = t.late ? addDays(t.stayFrom, -1) : t.bookBy;
  return date > lastDay ? (lastDay > t.start ? lastDay : t.start) : date;
}

const AVAILABLE = /\blast.minute\b[^.!?\n]{0,40}|\b(?:rooms?|dates?|villas?|stays?|slots?)\b[^.!?\n]{0,25}\b(?:available|free|open|left)\b|\bavailability\b|\b(?:book|reserve|secure)\b[^.!?\n]{0,30}\b(?:now|today|stay|dates?|rooms?)\b/i;
/** Flags wording that says or implies rooms are free when the owner has not confirmed it. */
export function availabilityIssues(body: Body, t: Timing | null): Issue[] {
  const m = t?.late && !t.roomsFree ? bodyText(body).match(AVAILABLE) : null;
  return m ? [{ quote: m[0].trim(), problem: "You have not confirmed that rooms are free for these dates.", suggestion: "Check your bookings first, or remove this line.", source: "rule" }] : [];
}
