import { z } from "zod";

export type Stage = "coordinate" | "research" | "strategy" | "draft" | "critique" | "revise" | "compliance";
export type Format = "post" | "reel_script";

export type Brand = {
  name: string;
  industry_slug: string;
  location: string;
  facts: string;
  contact: string;
  voice: string;
};

export type Run = {
  id: string;
  workspace_id: string;
  goal: string;
  post_from: string;
  post_until: string;
  brand_snapshot: Brand;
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

export type Agent = {
  slug: string;
  name: string;
  role: string;
  stage: "research" | "strategy" | "draft" | "critique" | "compliance";
  goal: string;
  instructions: string;
  output_format: string;
  stop_condition: string;
};

export type Skill = {
  slug: string;
  name: string;
  industry_tags: string[];
  applies_to: string[];
  when_to_use: string;
  steps: string[];
  output_format: string;
};

export type Industry = { slug: string; name: string; rules: string[]; blocked_phrases: string[] };

// Reply formats. Every field is required because Groq's strict mode needs that.

const summary = z.string().describe("Plain-English summary for the owner, 60 words at most");

export const coordinateSchema = z.object({
  picks: z.array(z.object({ agent: z.string().describe("agent id"), reason: z.string().describe("one sentence tied to this goal") })),
});

export const researchSchema = z.object({
  summary,
  audience: z.array(z.string()).describe("one or two guest types; label assumptions"),
  doubts: z.array(z.object({ doubt: z.string(), answer: z.string().describe("the fact that answers it, or 'unanswered'") })),
  timing: z.array(z.string()),
  strong_facts: z.array(z.string()),
  missing: z.array(z.string()).describe("missing details as questions to the owner, five at most"),
  booking: z.object({
    wants_bookings: z.boolean().describe("true if the goal is to fill a stay, event or date, even if it does not say so directly"),
    stay_from: z.string().describe("first date guests would stay, YYYY-MM-DD, only if the goal or facts give it or it is a fixed-date holiday; otherwise empty"),
  }),
});

export const strategySchema = z.object({
  summary,
  brief: z.string(),
  theme: z.string(),
  items: z.array(
    z.object({
      format: z.enum(["post", "reel_script"]),
      purpose: z.string().describe("the job of this item, 12 words at most"),
      angle: z.string().describe("one sentence"),
      asks_to_book: z.boolean().describe("true if this item asks readers to book or enquire about a stay"),
      date: z.string().describe("YYYY-MM-DD inside the posting window"),
    }),
  ),
});

export const sceneSchema = z.object({
  seconds: z.number(),
  shot: z.string(),
  voice: z.string(),
  on_screen: z.string(),
});

export const bodySchema = z.object({
  title: z.string().describe("short working title for the owner"),
  hook: z.string().describe("first line, under 90 characters"),
  caption: z.string().describe("the text after the hook; do not repeat the hook"),
  hashtags: z.array(z.string()),
  image_idea: z.string().describe("one real photo or cover frame to take on a phone"),
  scenes: z.array(sceneSchema).describe("reel scenes; an empty list for a post"),
});

export const draftSchema = z.object({
  summary,
  items: z.array(bodySchema.extend({ key: z.string().describe("the item id from the plan") })),
});

export const critiqueSchema = z.object({
  summary,
  reviews: z.array(
    z.object({
      key: z.string(),
      verdict: z.enum(["pass", "revise"]),
      weakest_line: z.string().describe("quoted, or empty if pass"),
      fix: z.string().describe("one specific change that the business facts already support, or empty if pass"),
      question: z.string().describe("if a better draft needs a fact that is missing, a question to the owner; otherwise empty"),
    }),
  ),
});

export const complianceSchema = z.object({
  summary,
  checks: z.array(
    z.object({
      key: z.string(),
      verdict: z.enum(["pass", "fix"]),
      issues: z.array(z.object({ quote: z.string(), problem: z.string(), suggestion: z.string() })),
    }),
  ),
});

export type Body = z.infer<typeof bodySchema>;
/** Runs saved before booking dates were added have no `booking`. */
type ResearchReply = z.infer<typeof researchSchema>;
export type Research = Omit<ResearchReply, "booking"> & { booking?: ResearchReply["booking"] };
export type Critique = z.infer<typeof critiqueSchema> & { questions?: string[] };
export type Compliance = z.infer<typeof complianceSchema>;
export type Issue = Compliance["checks"][number]["issues"][number] & { source: "agent" | "rule" };

export type PlanItem = { key: string; format: Format; purpose: string; angle: string; date: string | null; asks_to_book?: boolean };
export type Strategy = { summary: string; brief: string; theme: string; items: PlanItem[] };
export type Pick = { agent: string; reason: string; added_by: "coordinator" | "rule" };
export type Coordination = { picks: Pick[] };

export type Item = { id: string; item_key: string; format: Format; purpose: string; body: Body };
