import "server-only";
import { getUserId, userClient } from "./supabase/server";
import type { Body, Format, Issue, Run, Step } from "./engine/types";

export type Message = { id: string; author: "owner" | "agent" | "system"; agent_slug: string | null; kind: string; body: string; created_at: string };
export type ContentItem = {
  id: string; epoch: number; item_key: string; format: Format; purpose: string; suggested_date: string | null; current_version: number;
  body: Body; check_result: { issues: Issue[] } | null; status: string; scheduled_for: string | null;
};
export type ItemVersion = { version: number; body: Body; author: "agent" | "owner"; created_at: string };
export type AgentInfo = { slug: string; name: string; role: string };
export type Snapshot = { run: Run; steps: Step[]; messages: Message[]; items: ContentItem[]; agents: AgentInfo[] };

const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** True only if Row Level Security lets the signed-in user see this run. */
export async function canSeeRun(id: string) {
  if (!isUuid(id) || !(await getUserId())) return false;
  const { data } = await (await userClient()).from("runs").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}

/** The same check for one draft. */
export async function canSeeItem(id: string) {
  if (!isUuid(id) || !(await getUserId())) return false;
  const { data } = await (await userClient()).from("content_items").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}

export async function loadSnapshot(id: string): Promise<Snapshot | null> {
  if (!isUuid(id) || !(await getUserId())) return null;
  const db = await userClient();
  const [run, steps, messages, items, agents] = await Promise.all([
    db.from("runs").select("*").eq("id", id).maybeSingle(),
    db.from("run_steps").select("*").eq("run_id", id).order("started_at"),
    db.from("messages").select("*").eq("run_id", id).order("created_at"),
    db.from("content_items").select("*, calendar_events(scheduled_for)").eq("run_id", id).order("position"),
    db.from("agents").select("slug, name, role").order("sort"),
  ]);
  for (const r of [run, steps, messages, items, agents]) if (r.error) throw new Error(r.error.message);
  if (!run.data) return null;
  return {
    run: run.data,
    steps: steps.data!,
    messages: messages.data!,
    items: items.data!
      .filter((i) => i.epoch === run.data.epoch)
      .map(({ calendar_events: e, ...i }) => ({ ...i, scheduled_for: (Array.isArray(e) ? e[0] : e)?.scheduled_for ?? null })),
    agents: agents.data!,
  };
}
