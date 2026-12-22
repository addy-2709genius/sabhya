import type { Agent, Format, Run } from "./types";
import { rulesOf } from "./when";

/** Chooses agents from the file's own `when` and `core` rules. No AI is asked. */

/** Our industries, by the names the agents file uses. It has no hospitality agents, so its general guide is used. */
const INDUSTRY: Record<string, string> = {
  fintech: "Loans & finance", retail: "Retail & shop", restaurant: "Restaurant & food", clinic: "Clinic & healthcare",
  education: "Education & coaching", property: "Real estate", agency: "Marketing agency",
};
export const fileIndustry = (slug: string) => INDUSTRY[slug] ?? "Other";
const fileFormat = (f: Format) => (f === "reel_script" ? "reel" : f);

type Choice = Pick<Run, "mode" | "channels" | "formats" | "language"> & { industry: string };

export function matches(when: string, c: Choice) {
  return rulesOf(when).every((rule) => {
    const [key, value] = rule.split("=");
    if (key === "always") return true;
    if (key === "local") return Boolean(c.language);
    if (key === "industry") return value === fileIndustry(c.industry);
    if (key === "channel") return (c.channels as string[]).includes(value);
    if (key === "format") return (c.formats.map(fileFormat) as string[]).includes(value);
    return false;
  });
}

/** The agent that writes a planned item. */
export function writerFor(i: { channel?: string; format: Format }) {
  return i.format === "carousel" ? "carousel-writer" : i.format === "reel_script" ? "reel-scriptwriter" : `${i.channel ?? "instagram"}-writer`;
}

export type Selected = { agent: string; reason: string; added_by: "rule" | "writer" };

/**
 * A full run uses every agent whose rule matches. A quick run uses only the core ones, plus the writers its
 * formats need: no writer is marked core, and without one a run would produce nothing.
 */
export function selectTeam(agents: Agent[], c: Choice): Selected[] {
  const writers = new Set(c.formats.flatMap((format) => c.channels.map((channel) => writerFor({ channel, format }))));
  return [...agents]
    .sort((a, b) => a.sort - b.sort)
    .filter((a) => matches(a.runs_when, c) && (c.mode === "full" || a.core || writers.has(a.slug)))
    .map((a) => ({
      agent: a.slug,
      reason: a.role,
      added_by: c.mode === "quick" && !a.core ? "writer" : "rule",
    }));
}

/** Call and token limits. Each leaves room for retries and one change of direction. */
export const LIMITS = { quick: { call_limit: 26, token_limit: 80_000 }, full: { call_limit: 50, token_limit: 160_000 } };
/** Calls that a change of direction can use. */
export const REDO_CALLS = { quick: 9, full: 19 };

/** "industry=Other" and so on, in words for the library page. */
export function whenText(when: string) {
  return rulesOf(when)
    .map((r) => {
      const [k, v] = r.split("=");
      if (k === "always") return "Every company";
      if (k === "local") return "When posts are also written in a local language";
      if (k === "industry") return v === "Other" ? "Companies with no specialist guide" : `${v} companies`;
      return `${v[0].toUpperCase()}${v.slice(1)}${k === "format" ? "s" : ""}`;
    })
    .join(", ");
}
