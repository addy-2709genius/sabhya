import "server-only";
import { generate, LlmUnavailable, type LlmRequest, type LlmResult } from "../llm";
import { isDate } from "../dates";
import { isTime, today } from "../calendar";
import { bodyText, ruleIssues } from "./claims";
import { goalIssues } from "./goal";
import { groundReviews } from "./critic";
import { answeredText, asked, asksForBooking, availabilityIssues, bookingTiming, fitDate, questionsFor, researchFrom, spread, timingNote } from "./owner";
import { currentSteps, fixesOf, nextStep, type Planned } from "./plan";
import { ITEMS, stepPrompt, systemPrompt, type StepContext } from "./prompts";
import { fitScenes, reelProblem } from "./reel";
import { selectTeam, writerFor } from "./select";
import type { Store } from "./store";
import {
  briefSchema, discoverSchema, draftSchema, imagesSchema, languageSchema, notesSchema, repliesSchema, reviewSchema, shotsSchema, strategySchema, timesSchema,
  type Agent, type Body, type Coordination, type Discovery, type Notes, type PlanItem, type Refinement, type Run, type Step, type Strategy, type Times,
} from "./types";

export type AdvanceResult = "stepped" | "busy" | "stopped" | "completed";
type Generate = <T>(r: LlmRequest<T>) => Promise<LlmResult<T>>;

/** Longer than the slowest possible step, so a working step is never picked up twice. */
const LEASE_SECONDS = 330;
/** Room one more call may need. A run stops before it would cross its token limit. */
const TOKENS_PER_CALL = 6000;

class Stop extends Error {
  constructor(
    public reason: string,
    message: string,
  ) {
    super(message);
  }
}

function covers(expected: string[], got: { key: string }[]) {
  const keys = got.map((g) => g.key);
  const missing = expected.filter((k) => !keys.includes(k));
  return missing.length || new Set(keys).size !== keys.length ? `did not return each item once` : null;
}

/** Runs exactly one saved step of a run. Safe to call again after any crash. */
export async function advance(runId: string, store: Store, llm: Generate = generate, now = today()): Promise<AdvanceResult> {
  const token = crypto.randomUUID();
  const run = await store.claim(runId, token, LEASE_SECONDS);
  if (!run) {
    const now = await store.run(runId);
    return now.status === "running" ? "busy" : now.status === "completed" ? "completed" : "stopped";
  }

  let step: Step | null = null;
  try {
    const agents = await store.agents();
    const saved = await store.steps(runId);
    const planned = nextStep(run, saved, agents);
    if (planned?.stage === "strategy") {
      const waiting = questionsFor(run, researchFrom(saved), await store.answers(runId), now);
      if (waiting.length) {
        await store.pause(runId, "owner", `The agents have ${waiting.length === 1 ? "a question" : `${waiting.length} questions`} for you. Answer or skip ${waiting.length === 1 ? "it" : "them"} to start the plan.`);
        return "stopped";
      }
    }
    if (planned) {
      step = await store.startStep(run, planned);
      await perform(run, token, planned, step, agents, store, llm, now);
    }

    const after = await store.run(runId);
    if (after.epoch === run.epoch && !nextStep(after, await store.steps(runId), agents)) {
      await store.complete(after);
      return "completed";
    }
    return "stepped";
  } catch (e) {
    const known = e instanceof Stop || e instanceof LlmUnavailable;
    if (!known) console.error("Run step failed", e);
    const reason = e instanceof Stop ? e.reason : e instanceof LlmUnavailable ? e.kind : "error";
    const message = known ? (e as Error).message : "Something went wrong while saving this step. Your earlier work is saved. Resume to try again.";
    if (step) await store.updateStep(step.id, { status: reason === "error" ? "failed" : "waiting", status_note: message }).catch(() => {});
    await store.pause(runId, reason, message);
    return "stopped";
  } finally {
    await store.release(runId, token).catch((e) => console.error("Could not release run", e));
  }
}

const STRICT = (slug: string) => slug === "fact-checker" || slug.endsWith("-compliance");
const bullets = (list: string[]) => list.map((x) => `- ${x}`).join("\n");

async function perform(run: Run, token: string, p: Planned, step: Step, agents: Agent[], store: Store, llm: Generate, now: string) {
  const steps = currentSteps(run, await store.steps(run.id)).filter((s) => s.status === "done");
  const agent = agents.find((a) => a.slug === p.agentSlug);
  const finish = async (message: string, note: string | null = null) => {
    await store.say(run, step, message);
    await store.updateStep(step.id, { status: "done", status_note: note, finished_at: new Date().toISOString() });
  };

  // Choosing the team needs no AI: the agents file says when each one runs.
  if (p.stage === "coordinate") {
    const picks = selectTeam(agents, { ...run, industry: run.brand_snapshot.industry_slug });
    await store.updateStep(step.id, { output: { picks } satisfies Coordination });
    const name = (slug: string) => agents.find((a) => a.slug === slug)!.name;
    return finish(`This is a ${run.mode} run with ${picks.length} agents: ${picks.map((x) => name(x.agent)).join(", ")}. Each one works only if the plan needs it.`);
  }

  const strategy = steps.find((s) => s.step_key === "strategy:chair")?.output as Strategy | undefined;
  const plan = strategy?.items ?? [];
  const answers = await store.answers(run.id);
  const comments = await store.comments(run.id);
  const research = researchFrom(steps);
  const timing = bookingTiming(run, research, answers, now);
  const industry = await store.industry(run.brand_snapshot.industry_slug);
  const items = await store.items(run.id, run.epoch);
  const facts = [run.brand_snapshot.facts, run.brand_snapshot.contact, answeredText(answers), ...comments].join("\n");

  // The last check is code, so no AI reply can hide a problem.
  if (p.stage === "check") {
    const strict = fixesOf(steps).filter((f) => STRICT(f.by) && f.quote.trim());
    const checks = items.map((i) => {
      const text = JSON.stringify(i.body);
      const left = strict.filter((f) => f.key === i.item_key && text.includes(JSON.stringify(f.quote.trim()).slice(1, -1)));
      const reel = i.format === "reel_script" ? reelProblem(i.body) : null;
      return {
        key: i.item_key,
        issues: [
          ...goalIssues(i.body, run),
          ...left.map((f) => ({ quote: f.quote, problem: f.problem, suggestion: f.fix, source: "agent" as const })),
          ...ruleIssues(i.body, facts, industry.blocked_phrases),
          ...availabilityIssues(i.body, timing),
          ...(reel ? [{ quote: "", problem: `This reel is not complete: the agent ${reel}.`, suggestion: "Edit the reel before you film it.", source: "rule" as const }] : []),
        ],
      };
    });
    await store.saveChecks(run, step.epoch, checks);
    const flagged = checks.filter((c) => c.issues.length).length;
    return finish(flagged ? `Drafts that need a change before use: ${flagged} of ${checks.length}.` : `All ${checks.length} drafts passed the final check.`);
  }

  if (!agent) throw new Error(`Unknown agent ${p.agentSlug}`);

  const hooks = {
    beforeCall: async () => {
      const r = await store.run(run.id);
      if (r.tokens_used + TOKENS_PER_CALL > r.token_limit)
        throw new Stop("token_limit", `This run is close to its limit of ${r.token_limit.toLocaleString("en-IN")} tokens. What was finished is saved. Start a new run to continue.`);
      if (!(await store.reserveCall(run.id, token)))
        throw new Stop("call_limit", `This run has used all ${r.call_limit} of its AI calls. What was finished is saved. Start a new run to continue.`);
      await store.updateStep(step.id, { status: "working", status_note: null });
    },
    afterCall: (r: { refund: boolean; tokens: number }) => store.settleCall(run.id, r.refund, r.tokens),
    onWait: (seconds: number, provider: string, why: "limit" | "busy") =>
      store.updateStep(step.id, { status: "waiting", status_note: `${provider} is ${why === "busy" ? "busy" : "at its rate limit"}. Trying again in ${seconds} seconds.` }),
  };

  const mine = plan.filter((i) =>
    agent.slug === "reel-director" ? i.format === "reel_script" : agent.stage !== "create" || ["visual-designer", "language-writer"].includes(agent.slug) || writerFor(i) === agent.slug,
  );
  const keys = mine.map((i) => i.key);
  const skills = await store.skillsFor(agent.slug);
  const ctx: StepContext = {
    run, today: now, answers: answeredText(answers), timing, comments, photos: agent.stage === "create" ? await store.photos(run) : [], industry, strategy, items, fixes: fixesOf(steps),
    notes: steps
      .filter((s) => s.output && "points" in (s.output as object))
      .map((s) => ({ name: agents.find((a) => a.slug === s.agent_slug)?.name ?? "Agent", stage: s.stage, output: s.output as Notes })),
  };
  const base = { system: systemPrompt(agent, skills), prompt: stepPrompt(agent, ctx, mine) };

  /** Why the main AI was not used for this step. Kept on the finished step for the live room. */
  let switched: string | null = null;
  /** Asks the AI once and saves the reply at once, or reuses the reply an earlier try saved. */
  async function ask<T, O>(r: Pick<LlmRequest<T>, "schema" | "maxOutput" | "check">, tidy: (v: T) => O): Promise<O> {
    if (step.output) return step.output as O;
    const res = await llm({ ...base, ...r, hooks });
    switched = res.switched;
    const out = tidy(res.value);
    await store.updateStep(step.id, { output: out, provider: res.provider, model: res.model, tokens: res.tokens, skills_used: skills.map((s) => s.slug) });
    await store.markRan(agent!.slug);
    return out;
  }
  const same = <T,>(v: T) => v;
  const done = (...parts: (string | false | null | undefined)[]) => finish(parts.filter(Boolean).join("\n"), switched);
  const known = <T extends { key: string }>(list: T[], wanted = keys) => list.filter((x) => wanted.includes(x.key));
  /** Changes drafts in place while they are still being put together, so they stay version 1. */
  const patch = (version: number, bodies: { key: string; body: Body }[]) =>
    store.saveDrafts(run, step.epoch, version, bodies.map(({ key, body }) => {
      const position = plan.findIndex((x) => x.key === key);
      return { plan: plan[position], position, body };
    }));
  const first = run.post_from > now ? run.post_from : now;
  const bodyOf = (key: string) => items.find((i) => i.item_key === key)!.body;
  const format = (key: string) => plan.find((i) => i.key === key)!.format;
  /** Checks full drafts, from a writer or the chief editor. */
  const draftCheck = (wanted: string[]) => (v: { items: (Body & { key: string })[] }) => {
    const gap = covers(wanted, v.items);
    if (gap) return gap;
    for (const i of v.items) {
      const problem = format(i.key) === "reel_script" ? reelProblem(i) : null;
      if (problem) return problem;
      if (format(i.key) === "carousel" && ((i.slides?.length ?? 0) < 4 || i.slides!.length > 7)) return "returned a carousel without 4 to 7 slides";
    }
    return null;
  };
  const shape = ({ key, ...b }: Body & { key: string }) => ({
    key,
    body: { ...b, scenes: format(key) === "reel_script" ? fitScenes(b.scenes) : [], slides: format(key) === "carousel" ? b.slides : [] },
  });

  switch (agent.stage) {
    case "discover": {
      // Stay dates and free rooms are questions for places to stay only.
      const out: Discovery = agent.slug === "brief-reader" ? await ask({ schema: briefSchema, maxOutput: 700 }, (v) => (run.brand_snapshot.industry_slug === "hospitality" ? v : { ...v, booking: { wants_bookings: false, stay_from: "" } })) : await ask({ schema: discoverSchema, maxOutput: 600 }, same);
      const note = out.booking && timingNote(bookingTiming(run, { missing: [], booking: out.booking }, answers, now));
      return done(out.summary, bullets(out.points), note, out.questions.length > 0 && `Questions for you:\n${bullets(out.questions)}`);
    }
    case "strategy": {
      if (agent.slug !== "chair") {
        const out = await ask({ schema: notesSchema, maxOutput: 700 }, same);
        return done(out.summary, bullets(out.points));
      }
      const out = await ask(
        {
          schema: strategySchema,
          maxOutput: 1300,
          check: (v) => {
            if (!v.items.length) return "returned an empty plan";
            const odd = v.items.find((i) => !run.channels.includes(i.channel) || !run.formats.includes(i.format));
            if (odd) return `planned a ${odd.format} on ${odd.channel}, which the owner did not choose`;
            return timing?.late && !timing.roomsFree && v.items.some((i) => i.asks_to_book) ? "asked for bookings although the owner has not confirmed that rooms are free" : null;
          },
        },
        (v): Strategy => {
          const kept = v.items.slice(0, ITEMS[run.mode]).map((i) => ({ ...i, asks_to_book: asksForBooking(`${i.purpose} ${i.angle}`, i.asks_to_book) }));
          const dates = spread(kept.map((i) => fit(i.date, i.asks_to_book)), first);
          return { ...v, items: kept.map((i, n): PlanItem => ({ ...i, key: `item-${n + 1}`, date: dates[n] })) };
        },
      );
      return done(out.summary);
    }
    case "create": {
      if (agent.slug === "reel-director") {
        const out = await ask(
          { schema: shotsSchema, maxOutput: 1000, check: (v) => covers(keys, v.items) ?? (v.items.some((i) => i.scenes.length !== bodyOf(i.key).scenes.length) ? "changed the number of scenes" : null) },
          (v) => ({ ...v, items: known(v.items) }),
        );
        // The director may change what is filmed, never the words.
        await patch(1, out.items.map((i) => ({ key: i.key, body: { ...bodyOf(i.key), scenes: fitScenes(bodyOf(i.key).scenes.map((s, n) => ({ ...s, ...i.scenes[n] }))) } })));
        return done(out.summary);
      }
      if (agent.slug === "visual-designer") {
        const out = await ask({ schema: imagesSchema, maxOutput: 700, check: (v) => covers(keys, v.items) }, (v) => ({ ...v, items: known(v.items) }));
        await patch(1, out.items.map((i) => ({ key: i.key, body: { ...bodyOf(i.key), image_idea: i.image_idea } })));
        return done(out.summary);
      }
      if (agent.slug === "language-writer") {
        const out = await ask({ schema: languageSchema, maxOutput: 2000, check: (v) => covers(keys, v.items) }, (v) => ({ ...v, items: known(v.items) }));
        await patch(1, out.items.map((i) => ({ key: i.key, body: { ...bodyOf(i.key), local_caption: i.local_caption } })));
        return done(out.summary);
      }
      const out = await ask({ schema: draftSchema, maxOutput: 2200, check: draftCheck(keys) }, (v) => ({ ...v, items: known(v.items) }));
      await patch(1, out.items.map(shape));
      return done(out.summary);
    }
    case "refine": {
      if (agent.slug === "chief-editor") {
        const wanted = [...new Set(ctx.fixes.map((f) => f.key))];
        const out = await ask({ schema: draftSchema, maxOutput: 2800, check: draftCheck(wanted) }, (v) => ({ ...v, items: known(v.items, wanted) }));
        await patch(2, out.items.map(shape).map(({ key, body }) => ({ key, body: { ...body, image_idea: body.image_idea || bodyOf(key).image_idea, local_caption: body.local_caption || bodyOf(key).local_caption } })));
        return done(out.summary);
      }
      const before = steps.flatMap((s) => (s.stage === "refine" ? ((s.output as Partial<Refinement>).questions ?? []) : []));
      const out = await ask({ schema: reviewSchema, maxOutput: 1300, check: (v) => covers(keys, v.reviews) }, (v): Refinement => ({
        ...v,
        ...groundReviews(known(v.reviews), v.questions, facts, [...asked(answers), ...(research?.missing ?? []), ...before], STRICT(agent.slug)),
      }));
      const fixes = out.reviews.flatMap((r) => r.fixes.map((f) => `${bodyOf(r.key).title}: ${f.fix}`));
      return done(
        out.summary, bullets(fixes),
        out.questions.length > 0 && `Questions for you. Answer in a comment while the run is open, or add the details to your business page:\n${bullets(out.questions)}`,
      );
    }
    case "publish": {
      if (agent.slug === "calendar-planner") {
        const out = await ask({ schema: timesSchema, maxOutput: 800, check: (v) => covers(keys, v.times) ?? (v.times.some((t) => !isTime(t.time)) ? "gave a time that is not HH:MM" : null) }, (v): Times => ({ ...v, times: known(v.times) }));
        // The finished words decide whether a post must go out early enough to win a booking.
        const times = plan.flatMap((i) => out.times.filter((t) => t.key === i.key));
        const dates = spread(times.map((t) => {
          const i = plan.find((x) => x.key === t.key)!;
          const asks = asksForBooking(bodyText(bodyOf(t.key)), i.asks_to_book);
          return fit(t.date, asks) ?? (i.date && fit(i.date, asks));
        }), first);
        await store.saveTimes(run, step.epoch, times.map((t, n) => ({ key: t.key, time: t.time, date: dates[n] })));
        return done(out.summary, bullets(out.times.map((t) => `${bodyOf(t.key).title}, ${t.time}: ${t.reason}`)));
      }
      if (agent.slug === "reply-planner") {
        const out = await ask({ schema: repliesSchema, maxOutput: 900 }, same);
        return done(out.summary, bullets(out.replies.map((r) => `“${r.question}” ${r.answer}`)));
      }
      const out = await ask({ schema: notesSchema, maxOutput: 700 }, same);
      return done(out.summary, bullets(out.points));
    }
  }

  /** Keeps a date only if it can be used, and moves a booking post early enough. */
  function fit(date: string, asksToBook = false) {
    const d = isDate(date) ? fitDate(date, asksToBook, timing) : "";
    return d >= run.post_from && d >= now && d <= run.post_until ? d : null;
  }
}
