import { MONEY } from "./critic";
import type { Body, Issue } from "./types";

export function bodyText(b: Body) {
  return [b.title, b.hook, b.caption, b.hashtags.join(" "), b.image_idea, ...(b.slides ?? []), b.local_caption ?? "", ...b.scenes.flatMap((s) => [s.shot, s.voice, s.on_screen])].join("\n");
}

const MONEY_OR_PERCENT = /(?:₹|\brs\.?|\binr|\$|\busd)\s*\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s*(?:%|percent|rupees|\/-)/gi;
const PRICE_PRAISE = /\b(?:clear|transparent|upfront|honest|fair|simple|great|best|low|good)\s+(?:pric\w*|costs?|rates?|charges|fees)\b|\b(?:pric\w*|cost)\s+transparency\b|\bno hidden (?:costs?|charges|fees)\b|\baffordable\b|\bbudget.friendly\b/i;
const DEADLINE = /\b(?:book|reserve|secure|order|enquire|message|whatsapp|call|offer|ends?)\b[^.!?\n]{0,60}?\b(?:by|before|until|till)\s+((?:\d{1,2}(?:st|nd|rd|th)?\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{1,2}\b)?|\d{4}-\d{2}-\d{2}|(?:mon|tues|wednes|thurs|fri|satur|sun)day|tonight|tomorrow)/i;
const digits = (s: string) => s.replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0] ?? "";

/** Checks that need no AI, so an AI "pass" can never hide them. */
export function ruleIssues(body: Body, facts: string, blocked: string[]): Issue[] {
  const text = bodyText(body);
  const known = new Set((facts.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []) as string[]);
  const issues: Issue[] = [];

  for (const quote of new Set(text.match(MONEY_OR_PERCENT) ?? []))
    if (!known.has(digits(quote)))
      issues.push({ quote: quote.trim(), problem: "This number is not in your business details.", suggestion: "Remove it, or add the correct figure to your business details.", source: "rule" });

  if (!MONEY.test(facts)) {
    const m = text.match(PRICE_PRAISE);
    if (m && !facts.toLowerCase().includes(m[0].toLowerCase()))
      issues.push({ quote: m[0], problem: "This praises your prices, but no price is in your business details.", suggestion: "Remove it, or add your prices to your business details.", source: "rule" });
  }

  const due = text.match(DEADLINE);
  if (due && !facts.toLowerCase().includes(due[1].toLowerCase()))
    issues.push({ quote: due[0], problem: "This deadline is not in your business details.", suggestion: "Remove it, or add the real deadline to your business details.", source: "rule" });

  for (const phrase of blocked) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu"));
    if (m) issues.push({ quote: m[0], problem: "This wording is a claim that needs proof.", suggestion: "Replace it with something a guest can see or check.", source: "rule" });
  }
  return issues;
}
