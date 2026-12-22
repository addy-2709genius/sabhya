import "server-only";
import { generate, LlmUnavailable, type LlmRequest, type LlmResult } from "../llm";
import { isDate } from "../dates";
import { ruleIssues } from "./claims";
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
export async function advance(runId: string, store: Store, llm: Generate = generate): Promise<AdvanceResult> {
  const token = crypto.randomUUID();
  const run = await store.claim(runId, token, LEASE_SECONDS);
  if (!run) {
    const now = await store.run(runId);
    return now.status === "running" ? "busy" : now.status === "completed" ? "completed" : "stopped";
  }

  let step: Step | null = null;
  try {
    const agents = await store.agents();
    const planned = nextStep(run, await store.steps(runId), agents);
    if (planned) {
      step = await store.startStep(run, planned);
      await perform(run, token, planned, step, agents, store, llm);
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

async function perform(run: Run, token: string, p: Planned, step: Step, agents: Agent[], store: Store, llm: Generate) {
  const steps = currentSteps(run, await store.steps(run.id)).filter((s) => s.status === "done");
  const output = <T>(stage: string, round?: number) =>
    steps.find((s) => s.stage === stage && (round === undefined || s.round === round))?.output as T | undefined;

  const industry = await store.industry(run.brand_snapshot.industry_slug);
  const ctx: StepContext = {
    run,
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
      const questions = out.missing.slice(0, 5);
      return finish(questions.length ? `${out.summary}\n\nQuestions for you. Answer in a comment and the next agents will use it:\n${questions.map((q) => `- ${q}`).join("\n")}` : out.summary);
    }
    case "strategy": {
      const out = await ask(
        { ...base, schema: strategySchema, maxOutput: 1200, check: (v) => (v.items.length ? null : "returned an empty plan") },
        used,
        (v): Strategy => ({
          ...v,
          items: v.items.slice(0, MAX_ITEMS).map((i, n) => ({
            ...i,
            key: `item-${n + 1}`,
            date: isDate(i.date) && i.date >= run.post_from && i.date <= run.post_until ? i.date : null,
          })),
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
            const reel = v.items.find((i) => plan.find((x) => x.key === i.key)?.format === "reel_script" && !i.scenes.length);
            return reel ? "returned a reel without scenes" : null;
          },
        },
        used,
        (v) => ({ ...v, items: v.items.filter((i) => wanted.includes(i.key)) }),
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
        (v) => ({ ...v, reviews: v.reviews.filter((r) => keys.includes(r.key)) }),
      );
      const fixes = out.reviews.filter((r) => r.verdict === "revise");
      const label = (k: string) => ctx.items.find((i) => i.item_key === k)!.body.title;
      return finish([out.summary, ...fixes.map((f) => `${label(f.key)}: ${f.fix}`)].join("\n"));
    }
    case "compliance": {
      const keys = ctx.items.map((i) => i.item_key);
      const out: Compliance = await ask(
        { ...base, schema: complianceSchema, maxOutput: 1400, check: (v) => covers(keys, v.checks) },
        used,
        (v) => ({ ...v, checks: v.checks.filter((c) => keys.includes(c.key)) }),
      );
      const facts = [run.brand_snapshot.facts, run.brand_snapshot.contact, ...ctx.comments].join("\n");
      const checks = ctx.items.map((i) => {
        const c = out.checks.find((x) => x.key === i.item_key)!;
        const found = c.verdict === "fix" ? c.issues.map((x) => ({ ...x, source: "agent" as const })) : [];
        // A "fix" with no detail still must not show as ready.
        if (c.verdict === "fix" && !found.length)
          found.push({ quote: "", problem: "The checker asked for a change but gave no detail. Read this one closely.", suggestion: "", source: "agent" });
        return { key: i.item_key, issues: [...found, ...ruleIssues(i.body, facts, industry.blocked_phrases)] };
      });
      await store.saveChecks(run, step.epoch, checks);
      const flagged = checks.filter((c) => c.issues.length).length;
      return finish(`${out.summary}\n${flagged ? `Drafts that need a change before use: ${flagged} of ${checks.length}.` : `All ${checks.length} drafts passed.`}`);
    }
  }
}
