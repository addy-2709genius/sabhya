import { formatDate, windowDays } from "../dates";
import { goalRule } from "./goal";
import { timingBlock, type Timing } from "./owner";
import { REEL_RULE } from "./reel";
import { playbookText, playbooksFor, type TeamAgent } from "../team";
import type { Brand, Fix, Industry, Item, Notes, Run, Strategy } from "./types";

export const ITEMS = { quick: 3, full: 4 };
const owner = (label: string, text: string) => `<owner ${label}>\n${text.replace(/<\/?owner[^>]*>/gi, "")}\n</owner>`;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** An agent reads its own brief, its own skills, and its own part of the playbooks this campaign needs. */
export function systemPrompt(agent: TeamAgent, run: Run) {
  const books = playbooksFor({ industry: run.brand_snapshot.industry_slug, channels: run.channels, formats: run.formats, language: run.language });
  return `You are the ${agent.name} in a small marketing team. ${agent.role}
You give back: ${agent.output}.
You never: ${agent.never}.
Reply only with the requested JSON.

Your skills:
${agent.skills.map((s) => `- ${s.how}`).join("\n")}

${playbookText(agent.name, books)}`;
}

function brandBlock(b: Brand) {
  return owner("business", [`Name: ${b.name}`, `Location: ${b.location}`, `Facts: ${b.facts}`, b.contact && `How to book or ask: ${b.contact}`, b.voice && `Brand voice: ${b.voice}`].filter(Boolean).join("\n"));
}

function draftBlock(items: Item[]) {
  return items
    .map((i) => {
      const b = i.body;
      return [
        `[${i.item_key}] ${i.channel ?? "instagram"} ${i.format}, job: ${i.purpose}`,
        `Hook: ${b.hook}`, `Caption: ${b.caption}`, b.local_caption && `Local caption: ${b.local_caption}`, `Hashtags: ${b.hashtags.join(" ")}`, `Photo: ${b.image_idea}`,
        ...(b.slides ?? []).map((s, n) => `Slide ${n + 1}: ${s}`),
        ...b.scenes.map((s, n) => `Scene ${n + 1} (${s.seconds}s) shot: ${s.shot} | voice: ${s.voice} | on screen: ${s.on_screen}`),
      ].filter(Boolean).join("\n");
    })
    .join("\n\n");
}

export type StepContext = {
  run: Run;
  today: string;
  /** Answers the owner gave to the agents' questions. These are facts. */
  answers: string;
  timing: Timing | null;
  comments: string[];
  /** What the owner's chosen photos show. */
  photos: string[];
  industry: Industry;
  /** What the Researcher found. */
  found?: Notes;
  strategy?: Strategy;
  items: Item[];
  fixes: (Fix & { key: string })[];
};

export function stepPrompt(step: string, c: StepContext): string {
  const { run } = c;
  const plan = c.strategy?.items ?? [];
  const about = [
    c.answers && owner("answers to our questions, these are facts", clip(c.answers, 1500)),
    run.direction && owner("new direction, follow this over the original goal", run.direction),
    c.comments.length && owner("comments", c.comments.map((x) => `- ${clip(x, 300)}`).join("\n")),
    brandBlock(run.brand_snapshot),
  ];
  const goal = owner("goal, the occasion and dates named here are true", run.goal);
  const window = `Today: ${c.today}\nPosting window: ${run.post_from} to ${run.post_until}`;
  const join = (...parts: unknown[]) => parts.filter(Boolean).join("\n\n");
  const must = goalRule(run);
  /** The rule sits on the item it is about. Far from it, the model often forgot the rule. */
  const needs = (format: string) => (format === "reel_script" ? ` ${REEL_RULE}` : format === "carousel" ? " It needs 4 to 7 slides." : "");
  const theme = c.strategy && `Theme: ${c.strategy.theme}\nBrief: ${c.strategy.brief}`;

  switch (step) {
    case "discover:researcher":
      return join(goal, ...about, `${window}\nDays: ${windowDays(run.post_from, run.post_until).map((d) => formatDate(d)).join(", ")}`, "Ask a question only if the answer is not in the facts above.");
    case "strategy:strategist":
      return join(
        goal, ...about, window, timingBlock(c.timing), c.found && `What the Researcher found:\n${clip([c.found.summary, ...c.found.points].map((p) => `- ${p}`).join("\n"), 1800)}`,
        `Decide the plan: exactly ${ITEMS[run.mode]} items. Use only these channels: ${run.channels.join(", ")}. Use only these formats: ${run.formats.join(", ")}. Use each at least once if there is room.`, must,
      );
    case "create:writer":
      return join(
        goal, ...about,
        c.photos.length > 0 && `${owner("photos chosen for this campaign", c.photos.map((x) => `- ${clip(x, 100)}`).join("\n"))}\nBase photo ideas and shots on these real photos where they fit. Describe only what the words above say.`,
        theme, timingBlock(c.timing), must, run.language && `Local language: ${run.language}`,
        `Write one draft for each item. Use the id, without the brackets, as its key.\n${plan.map((i) => `[${i.key}] ${i.channel ?? "instagram"} ${i.format}, ${i.date ?? "no date"}. Job: ${i.purpose}. Angle: ${i.angle}${needs(i.format)}`).join("\n")}`,
      );
    case "refine:editor":
      return join(
        goal, ...about, c.timing?.late && timingBlock(c.timing), `Rules for this industry:\n${c.industry.rules.map((r) => `- ${r}`).join("\n")}`,
        `Review every draft and return each id once. If a draft needs a price, facility, view, offer or term that is not in the facts, write a question instead of a fix.\n\n${draftBlock(c.items)}`,
      );
    case "refine:writer": {
      const keys = [...new Set(c.fixes.map((f) => f.key))];
      return join(
        goal, ...about, c.timing?.late && timingBlock(c.timing),
        `Fixes to apply:\n${c.fixes.map((f) => `[${f.key}] ${f.quote ? `"${clip(f.quote, 120)}": ` : ""}${clip(f.fix, 200)}`).join("\n")}`,
        `This is your one correction. Return the full corrected version of only these drafts, with the same keys. Keep everything the fixes do not mention. ${must}`,
        keys.map((k) => [k, needs(plan.find((i) => i.key === k)?.format ?? "")]).filter(([, n]) => n).map(([k, n]) => `[${k}]${n}`).join("\n"),
        draftBlock(c.items.filter((i) => keys.includes(i.item_key))),
      );
    }
    case "publish:scheduler":
      return join(
        goal, ...about, window, timingBlock(c.timing),
        `The posts:\n${plan.map((i) => `[${i.key}] ${i.channel ?? "instagram"} ${i.format}, planned ${i.date ?? "no date"}: ${c.items.find((x) => x.item_key === i.key)?.body.hook ?? i.angle}`).join("\n")}`,
        "Give every item one date inside the posting window, not before today, and a time.",
      );
    default:
      throw new Error(`No instructions for step ${step}`);
  }
}
