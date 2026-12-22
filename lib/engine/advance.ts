import "server-only";
import { generate, LlmUnavailable, type LlmRequest, type LlmResult } from "../llm";
import { isDate } from "../dates";
import { today } from "../calendar";
import { ruleIssues } from "./claims";
import { groundReviews } from "./critic";
import { answeredText, asked, availabilityIssues, bookingTiming, fitDate, questionsFor, timingNote } from "./owner";
import { fitScenes, reelProblem } from "./reel";
import { currentSteps, nextStep, settleTeam, type Planned } from "./plan";
import { COORDINATOR_SYSTEM, coordinatorPrompt, MAX_ITEMS, pickSkills, stepPrompt, systemPrompt, type StepContext } from "./prompts";
import type { Store } from "./store";
import {
  complianceSchema, coordinateSchema, critiqueSchema, draftSchema, researchSchema, strategySchema,
  type Agent, type Compliance, type Coordination, type Critique, type Research, type Run, type Step, type Strategy,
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
      const research = saved.find((s) => s.stage === "research" && s.status === "done")?.output as Research | undefined;
      const waiting = questionsFor(run, research, await store.answers(runId), now);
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

async function perform(run: Run, token: string, p: Planned, step: Step, agents: Agent[], store: Store, llm: Generate, now: string) {
  const steps = currentSteps(run, await store.steps(run.id)).filter((s) => s.status === "done");
  const output = <T>(stage: string, round?: number) =>
    steps.find((s) => s.stage === stage && (round === undefined || s.round === round))?.output as T | undefined;

  const industry = await store.industry(run.brand_snapshot.industry_slug);
  const answers = await store.answers(run.id);
  const timing = bookingTiming(run, output<Research>("research"), answers, now);
  const ctx: StepContext = {
    run,
    today: now,
    answers: answeredText(answers),
    timing,
    comments: await store.comments(run.id),
    industry,
    research: output<Research>("research"),
    strategy: output<Strategy>("strategy"),
    items: await store.items(run.id, run.epoch),
    critique: p.stage === "revise" ? output<Critique>("critique", p.round) : undefined,
  };

  const hooks = {
    beforeCall: async () => {
      const now = await store.run(run.id);
      if (now.tokens_used + TOKENS_PER_CALL > now.token_limit)
        throw new Stop("token_limit", `This run is close to its limit of ${now.token_limit.toLocaleString("en-IN")} tokens. What was finished is saved. Start a new run to continue.`);
      if (!(await store.reserveCall(run.id, token)))
        throw new Stop("call_limit", `This run has used all ${now.call_limit} of its AI calls. What was finished is saved. Start a new run to continue.`);
      await store.updateStep(step.id, { status: "working", status_note: null });
    },
    afterCall: (r: { refund: boolean; tokens: number }) => store.settleCall(run.id, r.refund, r.tokens),
    onWait: (seconds: number, provider: string, why: "limit" | "busy") =>
      store.updateStep(step.id, { status: "waiting", status_note: `${provider} is ${why === "busy" ? "busy" : "at its rate limit"}. Trying again in ${seconds} seconds.` }),
  };

  /** Why the main AI was not used for this step. Kept on the finished step for the live room. */
  let switched: string | null = null;

  /** Asks the AI once and saves the reply at once, or reuses the reply an earlier try saved. */
  async function ask<T, O>(r: Omit<LlmRequest<T>, "hooks">, skills: string[], tidy: (v: T) => O): Promise<O> {
    if (step.output) return step.output as O;
    const res = await llm({ ...r, hooks });
    switched = res.switched;
    const out = tidy(res.value);
    await store.updateStep(step.id, { output: out, provider: res.provider, model: res.model, tokens: res.tokens, skills_used: skills });
    return out;
  }
  const same = <T,>(v: T) => v;
  const facts = [run.brand_snapshot.facts, run.brand_snapshot.contact, ctx.answers, ...ctx.comments].join("\n");
  const list = (qs: string[]) => qs.map((q) => `- ${q}`).join("\n");
  const finish = async (message: string) => {
    await store.say(run, step, message);
    await store.updateStep(step.id, { status: "done", status_note: switched, finished_at: new Date().toISOString() });
  };

  if (p.stage === "coordinate") {
    const out = await ask(
      { system: COORDINATOR_SYSTEM, prompt: coordinatorPrompt(run, agents), schema: coordinateSchema, maxOutput: 700 },
      [],
      (v): Coordination => ({ picks: settleTeam(v.picks, agents) }),
    );
    const name = (slug: string) => agents.find((a) => a.slug === slug)!.name;
    return finish(`I chose ${out.picks.length} agents for this goal.\n${out.picks.map((x) => `${name(x.agent)}: ${x.reason}`).join("\n")}`);
  }

  const agent = agents.find((a) => a.slug === p.agentSlug)!;
  const formats = ctx.strategy?.items.map((i) => i.format) ?? [];
  const skills = pickSkills(await store.skillsFor(agent.slug), industry.slug, formats);
  const used = skills.map((s) => s.slug);
  const base = { system: systemPrompt(agent, skills), prompt: stepPrompt(p.stage, ctx) };

  switch (p.stage) {
    case "research": {
      const out = await ask({ ...base, schema: researchSchema, maxOutput: 1200 }, used, same);
      const questions = questionsFor(run, out, answers, now).map((q) => q.text);
      const note = timingNote(bookingTiming(run, out, answers, now));
      return finish([out.summary, note, questions.length && `Questions for you:\n${list(questions)}`].filter(Boolean).join("\n\n"));
    }
    case "strategy": {
      const out = await ask(
        { ...base, schema: strategySchema, maxOutput: 1200, check: (v) => (!v.items.length ? "returned an empty plan" : timing?.late && !timing.roomsFree && v.items.some((i) => i.asks_to_book) ? "asked for bookings although the owner has not confirmed that rooms are free" : null) },
        used,
        (v): Strategy => ({
          ...v,
          items: v.items.slice(0, MAX_ITEMS).map((i, n) => {
            const date = isDate(i.date) ? fitDate(i.date, i.asks_to_book, timing) : "";
            return { ...i, key: `item-${n + 1}`, date: date >= run.post_from && date >= now && date <= run.post_until ? date : null };
          }),
        }),
      );
      return finish(out.summary);
    }
    case "draft":
    case "revise": {
      const plan = ctx.strategy!.items;
      const wanted =
        p.stage === "draft" ? plan.map((i) => i.key) : ctx.critique!.reviews.filter((r) => r.verdict === "revise").map((r) => r.key);
      const out = await ask(
        {
          ...base,
          schema: draftSchema,
          maxOutput: 2600,
          check: (v) => {
            const gap = covers(wanted, v.items);
            if (gap) return gap;
            const reels = v.items.filter((i) => plan.find((x) => x.key === i.key)?.format === "reel_script");
            return reels.map(reelProblem).find(Boolean) ?? null;
          },
        },
        used,
        (v) => ({ ...v, items: v.items.filter((i) => wanted.includes(i.key)).map((i) => ({ ...i, scenes: fitScenes(i.scenes) })) }),
      );
      await store.saveDrafts(
        run,
        step.epoch,
        p.round + 1,
        out.items.map(({ key, ...body }) => {
          const position = plan.findIndex((x) => x.key === key);
          return { plan: plan[position], position, body: plan[position].format === "post" ? { ...body, scenes: [] } : body };
        }),
      );
      return finish(out.summary);
    }
    case "critique": {
      const keys = ctx.items.map((i) => i.item_key);
      const out = await ask(
        { ...base, schema: critiqueSchema, maxOutput: 1000, check: (v) => covers(keys, v.reviews) },
        used,
        (v): Critique => ({
          ...v,
          ...groundReviews(v.reviews.filter((r) => keys.includes(r.key)), facts, [...asked(answers), ...(output<Research>("research")?.missing ?? []), ...(output<Critique>("critique", p.round - 1)?.questions ?? [])]),
        }),
      );
      const fixes = out.reviews.filter((r) => r.verdict === "revise");
      const label = (k: string) => ctx.items.find((i) => i.item_key === k)!.body.title;
      return finish([out.summary, ...fixes.map((f) => `${label(f.key)}: ${f.fix}`), ...(out.questions?.length ? [`\nQuestions for you. Answer in a comment while the run is open, or add the details to your business page:\n${list(out.questions)}`] : [])].join("\n"));
    }
    case "compliance": {
      const keys = ctx.items.map((i) => i.item_key);
      const out: Compliance = await ask(
        { ...base, schema: complianceSchema, maxOutput: 1400, check: (v) => covers(keys, v.checks) },
        used,
        (v) => ({ ...v, checks: v.checks.filter((c) => keys.includes(c.key)) }),
      );
      const checks = ctx.items.map((i) => {
        const c = out.checks.find((x) => x.key === i.item_key)!;
        const found = c.verdict === "fix" ? c.issues.map((x) => ({ ...x, source: "agent" as const })) : [];
        // A "fix" with no detail still must not show as ready.
        if (c.verdict === "fix" && !found.length)
          found.push({ quote: "", problem: "The checker asked for a change but gave no detail. Read this one closely.", suggestion: "", source: "agent" });
        return { key: i.item_key, issues: [...found, ...ruleIssues(i.body, facts, industry.blocked_phrases), ...availabilityIssues(i.body, timing)] };
      });
      await store.saveChecks(run, step.epoch, checks);
      const flagged = checks.filter((c) => c.issues.length).length;
      return finish(`${out.summary}\n${flagged ? `Drafts that need a change before use: ${flagged} of ${checks.length}.` : `All ${checks.length} drafts passed.`}`);
    }
  }
}
