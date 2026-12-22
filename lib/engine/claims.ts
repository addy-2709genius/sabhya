import type { Body, Issue } from "./types";

export function bodyText(b: Body) {
  return [b.title, b.hook, b.caption, b.hashtags.join(" "), b.image_idea, ...b.scenes.flatMap((s) => [s.shot, s.voice, s.on_screen])].join("\n");
}

const MONEY_OR_PERCENT = /(?:₹|\brs\.?|\binr|\$|\busd)\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s*(?:%|percent|rupees|\/-)/gi;
const digits = (s: string) => s.replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0] ?? "";

/** Checks that need no AI, so an AI "pass" can never hide them. */
export function ruleIssues(body: Body, facts: string, blocked: string[]): Issue[] {
  const text = bodyText(body);
  const known = new Set((facts.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []) as string[]);
  const issues: Issue[] = [];

  for (const quote of new Set(text.match(MONEY_OR_PERCENT) ?? []))
    if (!known.has(digits(quote)))
      issues.push({ quote: quote.trim(), problem: "This number is not in your business details.", suggestion: "Remove it, or add the correct figure to your business details.", source: "rule" });

  for (const phrase of blocked) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu"));
    if (m) issues.push({ quote: m[0], problem: "This wording is a claim that needs proof.", suggestion: "Replace it with something a guest can see or check.", source: "rule" });
  }
  return issues;
}
