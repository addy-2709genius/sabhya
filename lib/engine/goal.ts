import { namesDate, OCCASIONS } from "../occasions";
import type { Body, Brand, Issue, Run } from "./types";

/** Does a draft do what the owner asked for? Decided in code, so a reviewer that misses it cannot hide it. */

type Asked = Pick<Run, "goal" | "direction"> & { brand_snapshot: Pick<Brand, "name" | "location"> };
export type Topic = { names: string[]; occasion: boolean; in: (text: string) => boolean };

/** Words that say someone wants marketing, but not what it should be about. */
const VAGUE = new Set(
  `a an and are as at be been but by can could do does for from get gets getting give go have has help how i if in into is it its just like make making me more most my need needs next no not of on one or other our out over please should so some than that the their them then there these they this to up us very want wants we what when which who will with would you your
  plan plans planning campaign campaigns promote promotes promotion promotions marketing market advertise ads content post posts posting reel reels carousel carousels story stories instagram facebook linkedin social media online page brand business company property villa hotel homestay resort restaurant cafe shop store clinic school institute agency office place
  fill filling increase grow growth boost attract bring bringing drive improve launch run start show showcase tell let know find reach build book booking bookings enquiry enquiries inquiry inquiries lead leads sale sales sell selling customer customers client clients guest guests people visitor visitors visit visits audience follower followers awareness engagement room rooms stay stays
  day days week weeks month months year years season good great best better big new now soon today tomorrow early late first last few many lot lots quick simple nice special`.split(/\s+/),
);
const stem = (w: string) => w.replace(/ies$/, "y").replace(/(?<=..)(?:es|s)$/, "").slice(0, 6);
const NOT = /\b(?:not|no|without|except|avoid|skip|ignore)\s+(?:\S+\s+){0,2}$/i;

function topicIn(text: string, brand: Asked["brand_snapshot"]): Topic | null {
  const found = OCCASIONS.filter((o) => {
    const m = text.match(o.words);
    return m && !NOT.test(text.slice(0, m.index));
  });
  if (found.length) return { names: found.map((o) => o.name), occasion: true, in: (t) => found.some((o) => o.words.test(t) || namesDate(o, t)) };
  const own = new Set(`${brand.name} ${brand.location}`.toLowerCase().match(/[\p{L}\p{M}]+/gu));
  const words = [...new Set((text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => w.length > 2 && !VAGUE.has(w) && !own.has(w)))];
  if (!words.length) return null;
  const starts = words.map(stem);
  return { names: words, occasion: false, in: (t) => (t.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).some((w) => starts.some((s) => w.startsWith(s))) };
}

/** A new direction replaces the goal if it names a subject. “Make it warmer” does not, so the goal still counts. Null when the goal is too general to check. */
export function goalTopic(run: Asked): Topic | null {
  return (run.direction && topicIn(run.direction, run.brand_snapshot)) || topicIn(run.goal, run.brand_snapshot);
}

/** Only what readers see. A hashtag, a working title or a photo idea does not make a post about the goal. */
const publicText = (b: Body) => [b.hook, b.caption, b.local_caption ?? "", ...(b.slides ?? []), ...b.scenes.flatMap((s) => [s.voice, s.on_screen])].join("\n");
const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`);

export function goalIssues(body: Body, run: Asked): Issue[] {
  const t = goalTopic(run);
  if (!t || t.in(publicText(body))) return [];
  return [{
    quote: "", source: "rule",
    problem: t.occasion ? `This draft ignores your goal. It never mentions ${list(t.names)}.` : `This draft ignores your goal. It mentions nothing you asked for: ${list(t.names.slice(0, 6))}.`,
    suggestion: t.occasion ? `Edit it so readers can tell it is for ${list(t.names)}, or reject it.` : "Edit it so it is about your goal, or reject it.",
  }];
}

/** The same rule, for the agents that plan, write and edit. */
export function goalRule(run: Asked): string {
  const t = goalTopic(run);
  if (!t) return "";
  return t.occasion
    ? `Every item must be about ${list(t.names)}. Name it in the first line or the caption of every item. In a reel, also say it or show it on screen. A draft that never mentions it will be sent back.`
    : `Every item must serve the goal. Each one must mention at least one of these: ${t.names.slice(0, 8).join(", ")}.`;
}
