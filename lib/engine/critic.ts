import type { Fix, Refinement } from "./types";

export const MONEY = /(?:₹|\brs\.?|\binr|\$|\busd)\s*\d|\d\s*(?:rupees|\/-)/i;

/** Things a draft may only mention when the owner has supplied them. `fact` is what counts as supplied. */
const TOPICS: { ask: RegExp; fact: RegExp; question: string }[] = [
  { ask: /\b(?:pric\w*|costs?|rates?|tariffs?|affordab\w*|budget)\b|₹/i, fact: MONEY, question: "What are your prices, and what do they include?" },
  { ask: /\b(?:discounts?|deals?|packages?|special offers?|coupons?|early.bird)\b/i, fact: /\b(?:discounts?|deals?|packages?|offers?|coupons?|early.bird)\b/i, question: "Do you have an offer or package, and what are its terms?" },
  { ask: /\b(?:payments?|deposits?|refund\w*|cancel\w*)\b/i, fact: /\b(?:payments?|deposits?|advance|refund\w*|cancel\w*)\b/i, question: "What are your payment and cancellation terms?" },
  { ask: /\b(?:availab\w*|vacan\w*|last.minute)\b/i, fact: /\b(?:availab\w*|vacan\w*|rooms still free)\b/i, question: "Which dates are still free?" },
];
const PLACES = "pool jacuzzi sauna spa gym bonfire barbecue parking wi-fi wifi breakfast lunch dinner lift elevator garden lawn terrace balcony fireplace kitchen library playground yoga massage heating".split(" ");
const VIEW = /\b(\w+)\s+views?\b/gi;
const TAKES_OUT = /\b(?:remove|cut|delete|drop|omit|avoid|without|do not|don't|take out|instead of|leave out)\b/i;

const has = (facts: string, word: string) => facts.toLowerCase().replace(/wi-fi/g, "wifi").includes(word.replace("wi-fi", "wifi"));

/** Questions for the owner if this sentence asks for something the facts do not contain. */
function gaps(sentence: string, facts: string): string[] {
  if (TAKES_OUT.test(sentence)) return [];
  const found = TOPICS.filter((t) => t.ask.test(sentence) && !t.fact.test(facts)).map((t) => t.question);
  for (const p of PLACES) if (new RegExp(`\\b${p}s?\\b`, "i").test(sentence) && !has(facts, p)) found.push(`Do you have this: ${p}? If so, what should guests know about it?`);
  for (const [, kind] of sentence.matchAll(VIEW))
    if (/^(?:sea|ocean|beach|lake|river|mountain|valley|city|forest|garden|sunset|sunrise|hill)$/i.test(kind) && !(has(facts, "view") && has(facts, kind.toLowerCase()))) found.push(`Is there a ${kind.toLowerCase()} view, and from where?`);
  return found;
}

export const sameTopic = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase() || TOPICS.some((t) => t.ask.test(a) && t.ask.test(b));

/**
 * A reviewer may only ask for changes the facts support. Any part of a fix that needs a missing fact is
 * taken out and becomes a question for the owner, whatever the AI said. When a fix is about truth or a
 * rule (`keepProblem`), the problem still stands, so the fix becomes taking the words out.
 */
export function groundReviews(reviews: Refinement["reviews"], own: string[], facts: string, asked: string[], keepProblem: (f: Fix) => boolean = () => false) {
  const questions: string[] = [];
  const ask = (q: string) => {
    if (q.trim() && ![...asked, ...questions].some((x) => sameTopic(x, q))) questions.push(q.trim());
  };
  own.forEach(ask);
  const out = reviews.map((r) => ({
    ...r,
    fixes: r.fixes.flatMap((f) => {
      const kept = f.fix.split(/(?<=[.;!?])\s+/).filter((s) => {
        const missing = gaps(s, facts);
        missing.forEach(ask);
        return s.trim() && !missing.length;
      });
      if (kept.length) return [{ ...f, fix: kept.join(" ") }];
      return keepProblem(f) && f.quote.trim() ? [{ ...f, fix: "Remove these words, or say only what the business facts say." }] : [];
    }),
  }));
  return { reviews: out, questions: questions.slice(0, 5) };
}
