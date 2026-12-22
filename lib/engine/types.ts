import { z } from "zod";

export type AgentStage = "discover" | "strategy" | "create" | "refine" | "publish";
/** The last five are only found in runs made before the 44 agents. */
export type Stage = "coordinate" | AgentStage | "check" | "research" | "draft" | "critique" | "revise" | "compliance";
export type Format = "post" | "carousel" | "reel_script";
export type Channel = "instagram" | "facebook" | "linkedin";

export type Brand = { name: string; industry_slug: string; location: string; facts: string; contact: string; voice: string };

export type Run = {
  id: string;
  workspace_id: string;
  goal: string;
  post_from: string;
  post_until: string;
  brand_snapshot: Brand;
  mode: "quick" | "full";
  channels: Channel[];
  formats: Format[];
  /** The customers' own language, or empty for English only. */
  language: string;
  status: "running" | "paused" | "completed";
  pause_reason: string | null;
  pause_message: string | null;
  epoch: number;
  direction: string | null;
  calls_used: number;
  call_limit: number;
  tokens_used: number;
  token_limit: number;
  created_at: string;
  /** Photos the owner chose for this campaign. Missing on older runs. */
  media_ids?: string[];
};

export type Step = {
  id: string;
  epoch: number;
  step_key: string;
  stage: Stage;
  round: number;
  agent_slug: string | null;
  status: "working" | "waiting" | "done" | "failed";
  status_note: string | null;
  output: unknown;
  provider: string | null;
  model: string | null;
  skills_used: string[];
  tokens: number;
  started_at: string;
};

export type Agent = { slug: string; name: string; role: string; stage: AgentStage; runs_when: string; core: boolean; sort: number };
export type Skill = { slug: string; how: string };
export type Industry = { slug: string; name: string; rules: string[]; blocked_phrases: string[] };

// Reply formats. Every field is required because Groq's strict mode needs that.

const summary = z.string().describe("Plain-English summary for the owner, 40 words at most");
const points = z.array(z.string()).describe("your findings or proposals, six at most, one sentence each");
// Prompts show ids as [item-1], and models often copy the brackets.
const key = z.string().overwrite((k) => k.replace(/[[\]\s]/g, "")).describe("the item id, without the brackets");

export const notesSchema = z.object({ summary, points });

export const discoverSchema = notesSchema.extend({
  questions: z.array(z.string()).describe("facts that are missing and would change the posts, as short questions to the owner, two at most; empty if none"),
});

export const briefSchema = discoverSchema.extend({
  booking: z.object({
    wants_bookings: z.boolean().describe("true if the goal is to fill a stay, event or date, even if it does not say so directly"),
    stay_from: z.string().describe("first date guests would stay or attend, YYYY-MM-DD, only if the goal or facts give it or it is a fixed-date holiday; otherwise empty"),
  }),
});

export const strategySchema = z.object({
  summary,
  brief: z.string(),
  theme: z.string(),
  items: z.array(
    z.object({
      channel: z.enum(["instagram", "facebook", "linkedin"]),
      format: z.enum(["post", "carousel", "reel_script"]),
      purpose: z.string().describe("the job of this item, 12 words at most"),
      angle: z.string().describe("one sentence"),
      asks_to_book: z.boolean().describe("true if this item asks readers to book or enquire about a stay"),
      date: z.string().describe("YYYY-MM-DD inside the posting window"),
    }),
  ),
});

export const sceneSchema = z.object({ seconds: z.number(), shot: z.string(), voice: z.string(), on_screen: z.string() });

export const bodySchema = z.object({
  title: z.string().describe("short working title for the owner"),
  hook: z.string().describe("first line, under 90 characters"),
  caption: z.string().describe("the text after the hook; do not repeat the hook"),
  hashtags: z.array(z.string()),
  image_idea: z.string().describe("one real photo or cover frame to take on a phone"),
  scenes: z.array(sceneSchema).describe("reel scenes; an empty list for other formats"),
  slides: z.array(z.string()).describe("carousel slide texts; an empty list for other formats"),
  local_caption: z.string().describe("the caption in the customers' own language if one was given; otherwise empty"),
});

export const draftSchema = z.object({ summary, items: z.array(bodySchema.extend({ key })) });
export const shotsSchema = z.object({ summary, items: z.array(z.object({ key, scenes: z.array(z.object({ seconds: z.number(), shot: z.string() })) })) });
export const imagesSchema = z.object({ summary, items: z.array(z.object({ key, image_idea: z.string() })) });
export const languageSchema = z.object({ summary, items: z.array(z.object({ key, local_caption: z.string() })) });

export const reviewSchema = z.object({
  summary,
  reviews: z.array(
    z.object({
      key,
      fixes: z
        .array(z.object({ quote: z.string().describe("the exact words"), problem: z.string(), fix: z.string().describe("one change the business facts already support") }))
        .describe("empty if this draft passes"),
    }),
  ),
  questions: z.array(z.string()).describe("questions to the owner for facts a better draft needs; empty if none"),
});

export const timesSchema = z.object({
  summary,
  times: z.array(z.object({ key, date: z.string().describe("YYYY-MM-DD"), time: z.string().describe("HH:MM, 24-hour, India time"), reason: z.string() })),
});
export const repliesSchema = z.object({ summary, replies: z.array(z.object({ question: z.string(), answer: z.string() })) });

/** `slides` and `local_caption` are missing from drafts saved before the 44 agents. */
type FullBody = z.infer<typeof bodySchema>;
export type Body = Omit<FullBody, "slides" | "local_caption"> & Partial<Record<"local_caption", string>> & { slides?: string[] };
export type Notes = z.infer<typeof notesSchema>;
export type Discovery = z.infer<typeof discoverSchema> & { booking?: Booking };
export type Booking = { wants_bookings: boolean; stay_from: string };
/** What the owner still has to say, gathered from every agent that looked at the business. */
export type Research = { missing: string[]; booking?: Booking };
export type Fix = z.infer<typeof reviewSchema>["reviews"][number]["fixes"][number];
export type Refinement = z.infer<typeof reviewSchema>;
export type Times = z.infer<typeof timesSchema>;
export type Issue = { quote: string; problem: string; suggestion: string; source: "agent" | "rule" };

export type PlanItem = { key: string; channel?: Channel; format: Format; purpose: string; angle: string; date: string | null; asks_to_book?: boolean };
export type Strategy = { summary: string; brief: string; theme: string; items: PlanItem[] };
export type Coordination = { picks: { agent: string; reason: string; added_by: string }[] };
export type Item = { id: string; item_key: string; channel?: Channel; format: Format; purpose: string; suggested_date?: string | null; body: Body };
