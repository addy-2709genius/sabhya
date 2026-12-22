import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALBUMS, type Album } from "../media";
import type { Agent, Body, Industry, Issue, Item, PlanItem, Run, Skill, Step } from "./types";
import type { Planned } from "./plan";

/** Everything the engine reads or writes. Tests supply an in-memory version. */
export interface Store {
  claim(runId: string, token: string, seconds: number): Promise<Run | null>;
  release(runId: string, token: string): Promise<void>;
  run(runId: string): Promise<Run>;
  steps(runId: string): Promise<Step[]>;
  agents(): Promise<Agent[]>;
  skillsFor(agentSlug: string): Promise<Skill[]>;
  industry(slug: string): Promise<Industry>;
  comments(runId: string): Promise<string[]>;
  /** The owner's answers to the agents' questions, as saved by formatAnswers. */
  answers(runId: string): Promise<string[]>;
  items(runId: string, epoch: number): Promise<Item[]>;
  /** What the owner's chosen photos show, in the owner's words. The photos themselves are never sent to an AI. */
  photos(run: Run): Promise<string[]>;
  startStep(run: Run, p: Planned): Promise<Step>;
  updateStep(stepId: string, patch: Partial<Step> & { finished_at?: string }): Promise<void>;
  reserveCall(runId: string, token: string): Promise<boolean>;
  settleCall(runId: string, refund: boolean, tokens: number): Promise<void>;
  saveDrafts(run: Run, epoch: number, version: number, drafts: { plan: PlanItem; position: number; body: Body }[]): Promise<void>;
  saveChecks(run: Run, epoch: number, checks: { key: string; issues: Issue[] }[]): Promise<void>;
  /** Notes the first time an agent finished a step with real AI. */
  markRan(agentSlug: string): Promise<void>;
  saveTimes(run: Run, epoch: number, times: { key: string; date: string | null; time: string }[]): Promise<void>;
  say(run: Run, step: { id: string; agent_slug: string | null }, body: string): Promise<void>;
  pause(runId: string, reason: string, message: string): Promise<void>;
  complete(run: Run): Promise<void>;
}

export function supabaseStore(db: SupabaseClient): Store {
  async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
    const { data, error } = await q;
    if (error) throw new Error(`Database: ${error.message}`);
    return data as NonNullable<T>;
  }

  return {
    async claim(id, token, seconds) {
      const rows = await must(db.rpc("claim_run", { p_run: id, p_token: token, p_seconds: seconds }));
      return (rows as Run[])[0] ?? null;
    },
    async release(id, token) {
      await must(db.rpc("release_run", { p_run: id, p_token: token }));
    },
    run: (id) => must(db.from("runs").select("*").eq("id", id).single()),
    steps: (id) => must(db.from("run_steps").select("*").eq("run_id", id).order("started_at")),
    agents: () => must(db.from("agents").select("*").order("sort")),
    async skillsFor(slug) {
      const rows = await must(db.from("agent_skills").select("skills(slug, how, sort)").eq("agent_slug", slug));
      return (rows as unknown as { skills: Skill & { sort: number } }[]).map((r) => r.skills).sort((a, b) => a.sort - b.sort);
    },
    industry: (slug) => must(db.from("industries").select("*").eq("slug", slug).single()),
    async comments(id) {
      const rows = await must(
        db.from("messages").select("body").eq("run_id", id).eq("kind", "comment").order("created_at", { ascending: false }).limit(5),
      );
      return (rows as { body: string }[]).map((r) => r.body).reverse();
    },
    async answers(id) {
      const rows = await must(db.from("messages").select("body").eq("run_id", id).eq("author", "owner").eq("kind", "note").order("created_at"));
      return (rows as { body: string }[]).map((r) => r.body);
    },
    items: (id, epoch) => must(db.from("content_items").select("*").eq("run_id", id).eq("epoch", epoch).order("position")),
    async photos(run) {
      if (!run.media_ids?.length) return [];
      const rows = await must(db.from("media").select("album, label").eq("workspace_id", run.workspace_id).in("id", run.media_ids).neq("album", "logo"));
      const seen = (rows as { album: Album; label: string }[]).map((m) => m.label || `${ALBUMS[m.album]}, no description`);
      return [...new Set(seen)].slice(0, 12);
    },
    async startStep(run, p) {
      // An earlier try may have saved this step already; keep its output if so.
      return must(
        db
          .from("run_steps")
          .upsert(
            {
              workspace_id: run.workspace_id, run_id: run.id, epoch: run.epoch, step_key: p.key, stage: p.stage, round: p.round,
              agent_slug: p.agentSlug, status: "working", status_note: null, started_at: new Date().toISOString(),
            },
            { onConflict: "run_id,epoch,step_key" },
          )
          .select()
          .single(),
      );
    },
    async updateStep(id, patch) {
      await must(db.from("run_steps").update(patch).eq("id", id));
    },
    reserveCall: async (id, token) => {
      const { data, error } = await db.rpc("reserve_call", { p_run: id, p_token: token });
      if (error) throw new Error(`Database: ${error.message}`);
      return data === true;
    },
    async settleCall(id, refund, tokens) {
      await must(db.rpc("settle_call", { p_run: id, p_refund: refund, p_tokens: tokens }));
    },
    async saveDrafts(run, epoch, version, drafts) {
      const rows = await must(
        db
          .from("content_items")
          .upsert(
            drafts.map((d) => ({
              workspace_id: run.workspace_id, run_id: run.id, epoch, item_key: d.plan.key, position: d.position,
              channel: d.plan.channel ?? "instagram", format: d.plan.format, purpose: d.plan.purpose, suggested_date: d.plan.date, current_version: version, body: d.body,
            })),
            { onConflict: "run_id,epoch,item_key" },
          )
          .select("id, item_key"),
      );
      const ids = new Map((rows as { id: string; item_key: string }[]).map((r) => [r.item_key, r.id]));
      await must(
        db.from("content_versions").upsert(
          drafts.map((d) => ({ workspace_id: run.workspace_id, content_item_id: ids.get(d.plan.key), version, body: d.body, author: "agent" })),
          { onConflict: "content_item_id,version" },
        ),
      );
    },
    async saveChecks(run, epoch, checks) {
      for (const c of checks)
        await must(
          db
            .from("content_items")
            .update({ check_result: { issues: c.issues }, status: c.issues.length ? "needs_changes" : "ready" })
            .eq("run_id", run.id).eq("epoch", epoch).eq("item_key", c.key),
        );
    },
    async markRan(slug) {
      await must(db.from("agents").update({ first_run_at: new Date().toISOString() }).eq("slug", slug).is("first_run_at", null));
    },
    async saveTimes(run, epoch, times) {
      for (const t of times)
        await must(db.from("content_items").update({ suggested_date: t.date, suggested_time: t.date ? t.time : null }).eq("run_id", run.id).eq("epoch", epoch).eq("item_key", t.key));
    },
    async say(run, step, body) {
      await must(
        db.from("messages").upsert(
          { workspace_id: run.workspace_id, run_id: run.id, step_id: step.id, author: step.agent_slug ? "agent" : "system", agent_slug: step.agent_slug, body: body.slice(0, 4000) },
          { onConflict: "step_id" },
        ),
      );
    },
    // Both leave a run alone if the owner changed it while the step was working.
    async pause(id, reason, message) {
      await must(db.from("runs").update({ status: "paused", pause_reason: reason, pause_message: message }).eq("id", id).eq("status", "running"));
    },
    async complete(run) {
      await must(
        db.from("runs").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", run.id).eq("epoch", run.epoch).eq("status", "running"),
      );
    },
  };
}

