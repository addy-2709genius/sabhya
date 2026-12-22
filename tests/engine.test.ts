import { beforeEach, describe, expect, it } from "vitest";
import { readAgents, STAGES } from "@/lib/agent-file";
import { advance } from "@/lib/engine/advance";
import { matches, selectTeam } from "@/lib/engine/select";
import type { Store } from "@/lib/engine/store";
import type { Agent, Body, Issue, Item, PlanItem, Run, Step } from "@/lib/engine/types";
import { estimateTokens, LlmUnavailable } from "@/lib/llm";
import { FACTS_LIMIT } from "@/lib/profile";
import { industries } from "@/seed/industries";

const file = readAgents();
const agents: Agent[] = file.map((a, i) => ({ slug: a.id, name: a.name, role: a.job, stage: a.stage as Agent["stage"], runs_when: a.when, core: a.core, sort: STAGES.indexOf(a.stage as never) * 100 + i }));
const NOW = "2027-09-01";
const LONG = "word ".repeat(45).trim();
const body = (over: Partial<Body> = {}): Body => ({ title: "T", hook: "Diwali by the river", caption: LONG, hashtags: ["#coorg"], image_idea: "The porch", scenes: [], slides: [], local_caption: "", ...over });

function memory(run: Partial<Run> = {}, facts = "Three rooms. ₹3,500 a night with breakfast.") {
  const r: Run = {
    id: "r", workspace_id: "w", goal: "Plan Diwali week for my homestay", post_from: "2027-10-01", post_until: "2027-10-30",
    brand_snapshot: { name: "River House", industry_slug: "hospitality", location: "Coorg", facts, contact: "WhatsApp", voice: "Warm" },
    mode: "quick", channels: ["instagram"], formats: ["post", "reel_script"], language: "",
    status: "running", pause_reason: null, pause_message: null, epoch: 0, direction: null, calls_used: 0, call_limit: 50, tokens_used: 0, token_limit: 160000, created_at: "", ...run,
  };
  const s = { run: r, steps: [] as Step[], items: [] as (Item & { epoch: number; version: number; issues?: Issue[]; time?: string })[], said: [] as string[], comments: [] as string[], photos: [] as string[], answers: [] as string[], ran: new Set<string>(), locked: false, failSave: false };
  const store: Store = {
    claim: async () => (s.locked || r.status !== "running" ? null : ((s.locked = true), structuredClone(r))),
    release: async () => void (s.locked = false),
    run: async () => structuredClone(r),
    steps: async () => structuredClone(s.steps),
    agents: async () => agents,
    skillsFor: async (slug) => file.find((a) => a.id === slug)!.skills.map((k) => ({ slug: k.name, how: k.how })),
    industry: async () => industries[0],
    comments: async () => s.comments,
    answers: async () => s.answers,
    photos: async () => s.photos,
    items: async (_, epoch) => structuredClone(s.items.filter((i) => i.epoch === epoch).sort((a, b) => a.item_key.localeCompare(b.item_key))),
    startStep: async (run, p) => {
      let st = s.steps.find((x) => x.epoch === run.epoch && x.step_key === p.key);
      if (!st) s.steps.push((st = { id: `${run.epoch}/${p.key}`, epoch: run.epoch, step_key: p.key, stage: p.stage, round: p.round, agent_slug: p.agentSlug, status: "working", status_note: null, output: null, provider: null, model: null, skills_used: [], tokens: 0, started_at: "" }));
      st.status = "working";
      return structuredClone(st);
    },
    updateStep: async (id, patch) => void Object.assign(s.steps.find((x) => x.id === id)!, patch),
    reserveCall: async () => r.calls_used < r.call_limit && Boolean(++r.calls_used),
    settleCall: async (_, refund, tokens) => { if (refund) r.calls_used--; r.tokens_used += tokens; },
    saveDrafts: async (_, epoch, version, drafts) => {
      if (s.failSave) throw new Error("connection lost");
      for (const d of drafts) {
        s.items = s.items.filter((i) => !(i.epoch === epoch && i.item_key === d.plan.key));
        s.items.push({ id: d.plan.key, item_key: d.plan.key, channel: d.plan.channel, format: d.plan.format, purpose: d.plan.purpose, suggested_date: d.plan.date, body: d.body, epoch, version });
      }
    },
    saveChecks: async (_, epoch, checks) => { for (const c of checks) s.items.find((i) => i.epoch === epoch && i.item_key === c.key)!.issues = c.issues; },
    saveTimes: async (_, epoch, times) => { for (const t of times) Object.assign(s.items.find((i) => i.epoch === epoch && i.item_key === t.key)!, { suggested_date: t.date, time: t.time }); },
    markRan: async (slug) => void s.ran.add(slug),
    say: async (_, __, text) => void s.said.push(text),
    pause: async (_, reason, message) => { if (r.status === "running") Object.assign(r, { status: "paused", pause_reason: reason, pause_message: message }); },
    complete: async () => void (r.status = "completed"),
  };
  return { s, r, store };
}

const seen: { agent: string; system: string; prompt: string }[] = [];
type Fix = { quote: string; problem: string; fix: string };
type Opts = { plan?: Partial<PlanItem>[]; draft?: Partial<Body>; fixes?: Record<string, Fix[]>; questions?: string[]; booking?: object; switched?: string | null; edited?: Partial<Body>; asksWhenLate?: boolean; onAgent?: (slug: string) => void };
const PLAN: Partial<PlanItem>[] = [{ format: "post", date: "2027-10-21" }, { format: "reel_script", date: "2030-01-01" }, { format: "post", date: "2027-10-22" }];
const scenes = Array(4).fill({ seconds: 5, shot: "s", voice: "v", on_screen: "o" });

/** Stands in for the AI in tests only. It replies in the right format for each agent. */
function fakeAi(o: Opts = {}) {
  return (async (q: { system: string; prompt: string; hooks: { beforeCall(): Promise<void>; afterCall(r: object): Promise<void> }; schema: { parse(v: unknown): unknown }; check?: (v: never) => string | null }) => {
    await q.hooks.beforeCall();
    const name = q.system.match(/^You are the (.+?) in a small/)![1];
    const slug = agents.find((a) => a.name === name)!.slug;
    seen.push({ agent: slug, system: q.system, prompt: q.prompt });
    o.onAgent?.(slug);
    const keys = [...new Set([...q.prompt.matchAll(/^\[(item-\d)\] (?:instagram|facebook|linkedin)/gm)].map((m) => m[1]))];
    const plan = o.plan ?? PLAN;
    const format = (key: string) => plan[Number(key.slice(5)) - 1].format;
    const full = (key: string, over: Partial<Body> = {}) => ({ key, ...body(over), scenes: format(key) === "reel_script" ? scenes : [], slides: format(key) === "carousel" ? ["1", "2", "3", "4"] : [], ...(format(key) === "reel_script" && { caption: LONG }) });
    const special: Record<string, () => unknown> = {
      "brief-reader": () => ({ summary: "Brief.", points: ["One"], questions: o.questions ?? [], booking: o.booking ?? { wants_bookings: false, stay_from: "" } }),
      chair: () => ({ summary: "Plan.", brief: "b", theme: "t", items: plan.map((i) => ({ channel: "instagram", purpose: "Teach", angle: "a", asks_to_book: false, ...i })) }),
      "reel-director": () => ({ summary: "Shots.", items: keys.map((key) => ({ key, scenes: scenes.map((x) => ({ seconds: x.seconds, shot: "Better" })) })) }),
      "visual-designer": () => ({ summary: "Images.", items: keys.map((key) => ({ key, image_idea: "A window" })) }),
      "language-writer": () => ({ summary: "Hindi.", items: keys.map((key) => ({ key, local_caption: "नमस्ते" })) }),
      "chief-editor": () => ({ summary: "Edited.", items: keys.map((key) => full(key, { ...o.draft, ...o.edited })) }),
      "calendar-planner": () => ({ summary: "Times.", times: keys.map((key) => ({ key, date: "2027-10-25", time: "18:30", reason: "Evening." })) }),
      "reply-planner": () => ({ summary: "Replies.", replies: [{ question: "Is there parking?", answer: "Please ask us." }] }),
    };
    const reply = special[slug]?.() ?? (
      agents.find((a) => a.slug === slug)!.stage === "create" ? { summary: "Drafts.", items: keys.map((key) => full(key, o.draft)) }
      : agents.find((a) => a.slug === slug)!.stage === "refine" ? { summary: "Review.", reviews: keys.map((key) => ({ key, fixes: key === "item-1" ? (o.fixes?.[slug] ?? []) : [] })), questions: [] }
      : { summary: "Notes.", points: ["A point"], questions: [] });
    const value = q.schema.parse(reply);
    const problem = q.check?.(value as never) ?? null;
    await q.hooks.afterCall({ refund: false, tokens: 1000 });
    if (problem) throw new LlmUnavailable("error", problem);
    return { value, provider: "gemini", model: "m", tokens: 1000, switched: o.switched ?? null };
  }) as never;
}
async function runAll(store: Store, ai: never, now = NOW) {
  for (let i = 0; i < 60; i++) {
    const r = await advance("r", store, ai, now);
    if (r !== "stepped") return r;
  }
  throw new Error("never finished");
}
const ran = () => seen.map((x) => x.agent);
const QUICK = ["brief-reader", "fact-keeper", "audience-analyst", "local-business-guide", "campaign-planner", "idea-generator", "chair", "instagram-writer", "reel-scriptwriter", "fact-checker", "calendar-planner"];
const FULL = ["brief-reader", "fact-keeper", "audience-analyst", "objection-finder", "season-scout", "gap-finder", "local-business-guide", "positioning-lead", "campaign-planner", "offer-designer", "idea-generator", "devils-advocate", "chair", "instagram-writer", "reel-scriptwriter", "reel-director", "visual-designer", "fact-checker", "voice-editor", "clarity-editor", "critic", "calendar-planner", "reply-planner", "measurement-planner"];
beforeEach(() => void (seen.length = 0));

describe("choosing agents", () => {
  const pick = (o: object) => selectTeam(agents, { mode: "full", channels: ["instagram"], formats: ["post"], language: "", industry: "hospitality", ...o }).map((p) => p.agent);
  it("follows every kind of rule in the file", () => {
    const c = { mode: "full" as const, channels: ["linkedin" as const], formats: ["post" as const], language: "", industry: "fintech" };
    expect(["always", "local", "industry=Loans & finance", "industry=Other", "channel=linkedin&format=post", "channel=instagram&format=post", "format=reel"].map((w) => matches(w, c))).toEqual([true, false, true, false, true, false, false]);
  });
  it("gives each industry its own guide and reviewer, and the general guide when there is none", () => {
    expect(pick({ industry: "fintech" })).toEqual(expect.arrayContaining(["finance-guide", "finance-compliance"]));
    expect(pick({ industry: "fintech" })).not.toContain("local-business-guide");
    expect(pick({})).toContain("local-business-guide");
    expect(pick({}).filter((s) => s.endsWith("-compliance"))).toEqual([]);
  });
  it.each([["restaurant", "food-guide", "food-compliance"], ["retail", "retail-guide", "retail-compliance"], ["clinic", "care-educator", "health-compliance"], ["education", "learning-guide", "education-compliance"], ["property", "property-guide", "property-compliance"], ["agency", "agency-guide", "agency-compliance"]])("gives a %s its own guide and reviewer", (industry, guide, reviewer) => {
    const team = pick({ industry });
    expect(team.filter((s) => s.endsWith("-guide") || s === "care-educator")).toEqual([guide]);
    expect(team.filter((s) => s.endsWith("-compliance"))).toEqual([reviewer]);
  });
  it("adds language, channel and format agents only when they are wanted", () => {
    expect(pick({})).not.toContain("language-writer");
    expect(pick({ language: "Hindi" })).toEqual(expect.arrayContaining(["language-writer", "language-checker"]));
    expect(pick({ channels: ["facebook", "linkedin"], formats: ["post", "carousel"] })).toEqual(expect.arrayContaining(["facebook-writer", "linkedin-writer", "carousel-writer"]));
  });
  it("uses only core agents in a quick run, plus the writers it needs", () => {
    const team = selectTeam(agents, { mode: "quick", channels: ["instagram"], formats: ["post", "reel_script"], language: "", industry: "hospitality" });
    const core = new Set(agents.filter((a) => a.core).map((a) => a.slug));
    expect(team.filter((t) => !core.has(t.agent)).map((t) => [t.agent, t.added_by])).toEqual([["instagram-writer", "writer"], ["reel-scriptwriter", "writer"]]);
  });
  it("can reach all 44 agents", () => {
    const all = new Set<string>();
    // The three industry names our own list does not have yet are checked against the file's rules directly.
    for (const a of agents) {
      const industry = a.runs_when.match(/industry=(.+)/)?.[1];
      if (industry && !["Loans & finance", "Retail & shop", "Other"].includes(industry)) all.add(a.slug);
    }
    for (const industry of ["hospitality", "fintech", "retail"]) pick({ industry, channels: ["instagram", "facebook", "linkedin"], formats: ["post", "carousel", "reel_script"], language: "Hindi" }).forEach((s) => all.add(s));
    expect(all.size).toBe(44);
  });
});

describe("a run", () => {
  it("quick: runs the core agents and the writers in order, then completes", async () => {
    const { s, r, store } = memory();
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(ran()).toEqual(QUICK);
    expect(r).toMatchObject({ status: "completed", calls_used: 11, tokens_used: 11000 });
    expect(s.items.map((i) => i.issues)).toEqual([[], [], []]);
    expect(s.steps.every((x) => x.status === "done")).toBe(true);
    expect([...s.ran]).toEqual(QUICK);
  });
  it("full: runs every agent that fits", async () => {
    const { s, store } = memory({ mode: "full" });
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(ran()).toEqual(FULL);
    const reel = s.items.find((i) => i.format === "reel_script")!.body;
    expect([reel.scenes[0].shot, reel.scenes[0].voice, reel.image_idea]).toEqual(["Better", "v", "A window"]);
  });
  it("gives each agent its own ten skills and no one else's", async () => {
    const { store } = memory({ mode: "full", language: "Hindi" });
    await runAll(store, fakeAi());
    for (const x of seen)
      for (const a of file) for (const k of a.skills) expect(x.system.includes(`- ${k.how}\n`) || x.system.endsWith(`- ${k.how}`), `${x.agent} and ${k.name}`).toBe(a.id === x.agent);
  });
  it("skips a writer the plan did not need", async () => {
    const { store } = memory();
    await runAll(store, fakeAi({ plan: [{ format: "post", date: "2027-10-21" }] }));
    expect(ran()).not.toContain("reel-scriptwriter");
  });
  it("makes carousels and local captions", async () => {
    const { s, store } = memory({ mode: "full", formats: ["carousel"], language: "Hindi" });
    await runAll(store, fakeAi({ plan: [{ format: "carousel", date: "2027-10-21" }], fixes: { "clarity-editor": [{ quote: "word", problem: "p", fix: "Shorten the caption." }] } }));
    expect(s.items[0].body).toMatchObject({ slides: ["1", "2", "3", "4"], local_caption: "नमस्ते", scenes: [] });
    expect(ran()).toEqual(expect.arrayContaining(["carousel-writer", "language-writer", "language-checker", "chief-editor"]));
  });
  it("refuses a plan with a format or channel the owner did not choose", async () => {
    const { r, store } = memory({ formats: ["post"] });
    expect(await runAll(store, fakeAi())).toBe("stopped");
    expect(r.pause_message).toMatch(/did not choose/);
  });
  it("drops a planned date outside the posting window, and saves suggested times", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi());
    const plan = s.steps.find((x) => x.step_key === "strategy:chair")!.output as { items: PlanItem[] };
    expect(plan.items.map((i) => i.date)).toEqual(["2027-10-21", null, "2027-10-22"]);
    expect(s.items.map((i) => [i.item_key, i.suggested_date, i.time]).sort()).toEqual([["item-1", "2027-10-23", "18:30"], ["item-2", "2027-10-24", "18:30"], ["item-3", "2027-10-25", "18:30"]]);
  });
  it("keeps prompts short enough for the backup provider, even in the longest run", async () => {
    const { store } = memory({ mode: "full", language: "Hindi" }, "A long fact about the villa. ".repeat(51));
    await runAll(store, fakeAi({ draft: { caption: "word ".repeat(120) }, fixes: { critic: [{ quote: "word", problem: "p", fix: "Shorten the caption." }] } }));
    for (const x of seen) expect(estimateTokens(x.system + x.prompt), x.agent).toBeLessThan(3600);
  });
  it("keeps the reason for a switch of AI on the finished step", async () => {
    const { s, store } = memory();
    for (let i = 0; i < 2; i++) await advance("r", store, fakeAi({ switched: "Gemini limit reached" }), NOW);
    await advance("r", store, fakeAi(), NOW);
    expect(s.steps.map((x) => [x.status, x.status_note])).toEqual([["done", null], ["done", "Gemini limit reached"], ["done", null]]);
  });
});

describe("the owner's goal", () => {
  it("fails drafts that never mention it, even when every agent passes them", async () => {
    const { s, store } = memory();
    expect(await runAll(store, fakeAi({ draft: { hook: "Wake up by the river" } }))).toBe("completed");
    expect(s.items.map((i) => i.issues?.map((x) => x.problem))).toEqual(Array(3).fill(["This draft ignores your goal. It never mentions Diwali."]));
    expect(s.said.join("\n")).toContain("Drafts that need a change before use: 3 of 3.");
  });
  it("tells the planner, the writers and the chief editor to name it", async () => {
    const { store } = memory();
    await runAll(store, fakeAi({ fixes: { "fact-checker": [{ quote: "Diwali", problem: "p", fix: "Write it shorter." }] } }));
    for (const a of ["chair", "instagram-writer", "reel-scriptwriter", "chief-editor"]) expect(seen.find((x) => x.agent === a)!.prompt, a).toContain("Every item must be about Diwali.");
  });
  it("gives writers the owner's words about the chosen photos, and other agents nothing", async () => {
    const { s, store } = memory();
    s.photos.push("Porch at sunset");
    await runAll(store, fakeAi());
    expect(seen.filter((x) => x.prompt.includes("Porch at sunset")).map((x) => x.agent)).toEqual(["instagram-writer", "reel-scriptwriter"]);
  });
  it("asks about stay dates only for places to stay", async () => {
    const booking = { wants_bookings: true, stay_from: "" };
    const inn = memory(), cafe = memory();
    cafe.r.brand_snapshot.industry_slug = "restaurant";
    expect(await runAll(inn.store, fakeAi({ booking }))).toBe("stopped");
    expect(await runAll(cafe.store, fakeAi({ booking }))).toBe("completed");
  });
  it("still fits the backup AI's limit with the most facts an owner can give", async () => {
    const { s, store } = memory({ mode: "full", goal: `Plan Diwali. ${"g".repeat(480)}` }, "f".repeat(FACTS_LIMIT));
    s.photos.push(...Array.from({ length: 12 }, (_, i) => `${i} ${"p".repeat(98)}`));
    await runAll(store, fakeAi({ draft: { caption: "word ".repeat(120) } }));
    for (const x of seen) expect(estimateTokens(x.system + x.prompt), x.agent).toBeLessThan(5000);
  });
});

describe("reviewers and the chief editor", () => {
  const fix = (f: string, quote = "word") => [{ quote, problem: "Weak", fix: f }];
  it("does not call the chief editor when there is nothing to fix", async () => {
    await runAll(memory().store, fakeAi());
    expect(ran()).not.toContain("chief-editor");
  });
  it("sends only the drafts with fixes to the chief editor, as version 2", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ fixes: { "fact-checker": fix("Say three rooms.") } }));
    expect(seen.find((x) => x.agent === "chief-editor")!.prompt).not.toContain("[item-2]");
    expect(s.items.map((i) => [i.item_key, i.version]).sort()).toEqual([["item-1", 2], ["item-2", 1], ["item-3", 1]]);
  });
  it("does not act on a critic who asks for a missing price, and asks the owner", async () => {
    const { s, store } = memory({ mode: "full" }, "Three rooms.");
    await runAll(store, fakeAi({ fixes: { critic: fix("Mention pricing transparency.") } }));
    expect(ran()).toContain("critic");
    expect(ran()).not.toContain("chief-editor");
    expect(s.said.join()).toContain("What are your prices, and what do they include?");
  });
  it("keeps a warning when words the fact checker rejected are still there", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ draft: { hook: "The finest stay this Diwali" }, fixes: { "fact-checker": fix("Remove finest.", "The finest stay") } }));
    expect(s.items.find((i) => i.item_key === "item-1")!.issues).toMatchObject([{ quote: "The finest stay", source: "agent" }]);
  });
  it("drops the warning once the words are gone", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ draft: { hook: "The finest stay this Diwali" }, edited: { hook: "Three rooms for Diwali" }, fixes: { "fact-checker": fix("Remove finest.", "The finest stay") } }));
    expect(s.items.find((i) => i.item_key === "item-1")!.issues).toEqual([]);
  });
  it("flags invented prices and blocked wording even when every agent passes them", async () => {
    const { s, store } = memory();
    await runAll(store, fakeAi({ draft: { caption: "Stay for ₹2,999. 20% off, guaranteed. Usually ₹3,500." } }));
    expect(s.items.find((i) => i.item_key === "item-1")!.issues!.map((i) => i.quote)).toEqual(["₹2,999", "20%", "guaranteed"]);
  });
  it("accepts a price the owner gave in a comment", async () => {
    const { s, store } = memory();
    s.comments.push("The bonfire costs ₹800");
    await runAll(store, fakeAi({ draft: { caption: "Bonfire for ₹800." } }));
    expect(s.items.find((i) => i.item_key === "item-1")!.issues).toEqual([]);
  });
});

describe("questions and booking dates", () => {
  const FREE = "Are rooms still free for stays from Sun, 31 Oct, 2027? Answer yes only if you have checked.";
  const booking = { wants_bookings: true, stay_from: "2027-10-31" };
  const plan = [{ format: "post" as const, date: "2027-10-28", asks_to_book: true }];

  it("waits for the owner's answers before the plan starts, then uses them", async () => {
    const { s, r, store } = memory();
    const ai = fakeAi({ questions: ["What time is check-in?"] });
    expect(await runAll(store, ai)).toBe("stopped");
    expect(ran()).toEqual(QUICK.slice(0, 4));
    expect(r).toMatchObject({ status: "paused", pause_reason: "owner", pause_message: expect.stringMatching(/a question for you/) });
    s.answers.push("What time is check-in?\n2 pm");
    r.status = "running";
    expect(await runAll(store, ai)).toBe("completed");
    expect(seen.find((x) => x.agent === "chair")!.prompt).toContain("What time is check-in? 2 pm");
  });
  it("moves a booking post to two weeks before the stay", async () => {
    const { s, store } = memory();
    expect(await runAll(store, fakeAi({ booking, plan }))).toBe("completed");
    expect(s.items[0].suggested_date).toBe("2027-10-17");
  });
  it("moves a post early when its words ask for a booking, whatever the plan calls it, and gives each its own day", async () => {
    const { s, store } = memory();
    const plan = [0, 1, 2].map(() => ({ format: "post" as const, date: "2027-10-28", asks_to_book: false }));
    await runAll(store, fakeAi({ booking, plan, draft: { caption: "Send a message to book your stay." } }));
    expect(s.items.map((i) => [i.item_key, i.suggested_date]).sort()).toEqual([["item-1", "2027-10-15"], ["item-2", "2027-10-16"], ["item-3", "2027-10-17"]]);
  });
  it("shows reviewers the goal, and never gives them the planning date", async () => {
    await runAll(memory().store, fakeAi({ booking, plan }));
    const x = seen.find((y) => y.agent === "fact-checker")!;
    expect(x.prompt).toContain("Plan Diwali week");
    expect(x.prompt).not.toContain("2027-10-17");
  });
  it("asks if rooms are free when it is late, and refuses booking posts after a no", async () => {
    const { s, r, store } = memory();
    const late = "2027-10-25";
    expect(await runAll(store, fakeAi({ booking, plan }), late)).toBe("stopped");
    expect(s.said.join()).toMatch(/It is late to win bookings/);
    s.answers.push(`${FREE}\nNo`);
    r.status = "running";
    expect(await runAll(store, fakeAi({ booking, plan }), late)).toBe("stopped");
    expect(r.pause_message).toMatch(/not confirmed that rooms are free/);
  });
  it("offers last-minute availability after a yes, before the stay begins", async () => {
    const { s, store } = memory();
    s.answers.push(`${FREE}\nYes`);
    expect(await runAll(store, fakeAi({ booking, plan }), "2027-10-25")).toBe("completed");
    expect(seen.find((x) => x.agent === "chair")!.prompt).toContain("last-minute availability the main");
    expect(s.items[0].suggested_date! < "2027-10-31").toBe(true);
  });
  it("flags words that say rooms are free when the owner skipped the question", async () => {
    const { s, store } = memory();
    s.answers.push(`${FREE}\nSkipped`);
    await runAll(store, fakeAi({ booking, plan: [{ format: "post", date: "2027-10-28" }], draft: { caption: "Rooms are available." } }), "2027-10-25");
    expect(s.items[0].issues!.map((i) => i.problem)).toEqual(["You have not confirmed that rooms are free for these dates."]);
  });
});

describe("limits and recovery", () => {
  it("never goes over the call limit", async () => {
    const { r, store } = memory({ call_limit: 3 });
    expect(await runAll(store, fakeAi())).toBe("stopped");
    expect(r).toMatchObject({ calls_used: 3, status: "paused", pause_reason: "call_limit" });
  });
  it("stops before crossing the token limit", async () => {
    const { r, store } = memory({ token_limit: 8500 });
    await runAll(store, fakeAi());
    expect(r).toMatchObject({ status: "paused", pause_reason: "token_limit" });
    expect(r.tokens_used).toBeLessThanOrEqual(8500);
  });
  it("pauses with the message when every AI is out, then resumes where it stopped", async () => {
    const { s, r, store } = memory();
    let out = true;
    const ai = fakeAi({ onAgent: (a) => { if (a === "instagram-writer" && out) throw new LlmUnavailable("quota", "All are out."); } });
    expect(await runAll(store, ai)).toBe("stopped");
    expect(r).toMatchObject({ status: "paused", pause_reason: "quota", pause_message: "All are out." });
    expect(s.items).toEqual([]);
    out = false;
    r.status = "running";
    expect(await runAll(store, ai)).toBe("completed");
    expect(ran().filter((x) => x === "chair")).toHaveLength(1);
  });
  it("reuses a saved reply instead of generating it again", async () => {
    const { s, r, store } = memory();
    s.failSave = true;
    expect(await runAll(store, fakeAi())).toBe("stopped");
    expect(r.pause_reason).toBe("error");
    s.failSave = false;
    r.status = "running";
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(ran().filter((x) => x === "instagram-writer")).toHaveLength(1);
  });
  it("does not let two requests work on one run", async () => {
    const { s, store } = memory();
    s.locked = true;
    expect(await advance("r", store, fakeAi(), NOW)).toBe("busy");
    expect(seen).toEqual([]);
  });
});

describe("the owner", () => {
  it("can redirect: what was found out is kept, the plan and drafts are redone", async () => {
    const { s, r, store } = memory();
    for (let i = 0; i < 9; i++) await advance("r", store, fakeAi(), NOW);
    const before = seen.length;
    Object.assign(r, { epoch: 1, direction: "Focus on couples" });
    expect(await runAll(store, fakeAi())).toBe("completed");
    expect(ran().slice(before)).toEqual(QUICK.slice(4));
    expect(seen[before].prompt).toContain("Focus on couples");
    expect(s.items.filter((i) => i.epoch === 1)).toHaveLength(3);
  });
  it("keeps a pause made while a step is working, and saves that step", async () => {
    const { s, r, store } = memory();
    await advance("r", store, fakeAi(), NOW);
    await advance("r", store, fakeAi({ onAgent: () => void Object.assign(r, { status: "paused", pause_reason: "owner" }) }), NOW);
    expect(r).toMatchObject({ status: "paused", pause_reason: "owner" });
    expect(s.steps[1].status).toBe("done");
    expect(await advance("r", store, fakeAi(), NOW)).toBe("stopped");
  });
  it("comments reach the next step", async () => {
    const { s, store } = memory();
    s.comments.push("Mention the bonfire");
    for (let i = 0; i < 2; i++) await advance("r", store, fakeAi(), NOW);
    expect(seen[0].prompt).toContain("Mention the bonfire");
  });
});
