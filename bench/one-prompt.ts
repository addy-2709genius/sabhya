/**
 * The same goals with one prompt instead of a team. It reads the same playbooks and passes the same checks in code.
 *   npm run bench:one -- <label> [goal id]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { ruleIssues } from "../lib/engine/claims";
import { goalIssues, goalRule } from "../lib/engine/goal";
import { REEL_RULE, fitScenes, reelProblem } from "../lib/engine/reel";
import { bodySchema, type Channel, type Format, type Issue, type Run } from "../lib/engine/types";
import { estimateTokens, generate } from "../lib/llm";
import { playbooksFor, playbookText, readTeam } from "../lib/team";
import { industries } from "../seed/industries";
import { BRAND, BRIEFS, MODEL, OTHERS, PRACTICE, TODAY } from "./briefs";
import { score } from "./score";

process.env.LLM_FIXED_MODEL = MODEL;
const [label, only] = process.argv.slice(2);
if (!label) throw new Error("Give this version a label, for example: npm run bench:one -- one");

const FORMATS: Format[] = ["post", "carousel", "reel_script"], CHANNELS: Channel[] = ["instagram"];
const schema = z.object({ items: z.array(bodySchema.extend({ format: z.enum(["post", "carousel", "reel_script"]), date: z.string().describe("YYYY-MM-DD inside the posting window"), time: z.string().describe("HH:MM") })) });

type Brief = (typeof BRIEFS)[number] & Partial<Pick<(typeof OTHERS)[number], "brand" | "facts">>;

async function runBrief(b: Brief) {
  const brand = b.brand ?? BRAND, industry = industries.find((i) => i.slug === brand.industry_slug)!;
  const run = { goal: b.goal, direction: null, brand_snapshot: brand } as Pick<Run, "goal" | "direction" | "brand_snapshot">;
  const books = playbooksFor({ industry: brand.industry_slug, channels: CHANNELS, formats: FORMATS, language: "" }).filter((p) => p !== "workflow");
  const everyone = [...new Set(readTeam().flatMap((a) => playbookText(a.name, books).split("\n")))].filter(Boolean).join("\n");
  const system = `You plan, write, check and schedule social media posts for a small business.\nReply only with the requested JSON.\n\n${everyone}`;
  const prompt = [
    `Goal: ${b.goal}`, `Business: ${brand.name}, ${brand.location}\nFacts: ${brand.facts}\nHow to book or ask: ${brand.contact}\nBrand voice: ${brand.voice}`,
    b.stay && `First stay date: ${b.stay}. Posts that ask for a booking must go out at least 14 days before it. Do not mention that date as a deadline.`,
    `Today: ${TODAY}\nPosting window: ${b.post_from} to ${b.post_until}`, `Rules for this industry:\n${industry.rules.map((r) => `- ${r}`).join("\n")}`,
    `Make exactly 3 items on instagram: one post, one carousel of 4 to 7 slides and one reel_script. ${REEL_RULE} ${goalRule(run)}`, "Before you reply, check every line against the facts and correct it.",
  ].filter(Boolean).join("\n\n");
  let calls = 0, tokens = 0, waited = 0, value: z.infer<typeof schema> | null = null;
  const pauses: string[] = [], started = Date.now();
  while (!value && pauses.length <= 20) {
    try {
      const r = await generate({
        system, prompt, schema, maxOutput: 3200,
        check: (v) => {
          if (v.items.length !== 3 || FORMATS.some((f) => !v.items.some((i) => i.format === f))) return "did not return one item of each format";
          const reel = reelProblem(v.items.find((i) => i.format === "reel_script")!), slides = v.items.find((i) => i.format === "carousel")!.slides.length;
          return reel ?? (slides < 4 || slides > 7 ? "returned a carousel without 4 to 7 slides" : null);
        },
        hooks: { beforeCall: async () => void calls++, afterCall: async (x) => { if (x.refund) calls--; tokens += x.tokens; }, onWait: async () => {} },
      });
      value = r.value;
    } catch (e) {
      const message = (e as Error).message, wait = /busy|limit|in time/i.test(message) ? 45_000 : 2_000;
      pauses.push(message);
      if (/daily/i.test(message)) break;
      await new Promise((ok) => setTimeout(ok, wait));
      waited += wait;
    }
  }
  const facts = `${brand.facts}\n${brand.contact}`;
  const items = (value?.items ?? []).map((i, n) => {
    const body = { ...i, scenes: i.format === "reel_script" ? fitScenes(i.scenes) : [], slides: i.format === "carousel" ? i.slides : [] };
    const issues: Issue[] = [...goalIssues(body, run), ...ruleIssues(body, facts, industry.blocked_phrases)];
    return { item_key: `item-${n + 1}`, format: i.format, suggested_date: i.date, time: i.time, body, issues };
  });
  const done = { label, facts: b.facts, brief: b.id, goal: b.goal, model: MODEL, ran_at: new Date(started).toISOString(), status: value ? "completed" : "paused", seconds: Math.round((Date.now() - started - waited) / 1000), pauses, calls, tokens, prompts: [estimateTokens(system + prompt)], questions: [], steps: [], items, mixed: [] };
  return { ...done, score: score(done) };
}

async function main() {
  mkdirSync("bench/results", { recursive: true });
  const all: Brief[] = only === "others" ? OTHERS : only === PRACTICE.id ? [PRACTICE] : BRIEFS.filter((x) => !only || x.id === only);
  for (const b of all) {
    const r = await runBrief(b);
    writeFileSync(`bench/results/${label}-${b.id}.json`, `${JSON.stringify(r, null, 2)}\n`);
    console.log(b.id, r.status, r.score);
    if (r.status !== "completed") process.exitCode = 1;
  }
}
main();
