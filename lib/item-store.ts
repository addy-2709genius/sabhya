import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { answeredText } from "./engine/owner";
import type { ItemState, ItemStore } from "./items";
import type { Body, Brand } from "./engine/types";

export function supabaseItemStore(db: SupabaseClient): ItemStore {
  async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
    const { data, error } = await q;
    if (error) throw new Error(`Database: ${error.message}`);
    return data as NonNullable<T>;
  }
  return {
    async load(id) {
      const row = (await must(
        db.from("content_items").select("id, workspace_id, run_id, format, status, current_version, posted_at, runs(status, pause_reason, goal, direction, brand_snapshot)").eq("id", id).single(),
      )) as unknown as Omit<ItemState, "run"> & { run_id: string; runs: { status: string; pause_reason: string | null; goal: string; direction: string | null; brand_snapshot: Brand } };
      const brand = row.runs.brand_snapshot;
      const [industry, comments] = await Promise.all([
        must(db.from("industries").select("blocked_phrases").eq("slug", brand.industry_slug).single()),
        must(db.from("messages").select("body, kind").eq("run_id", row.run_id).in("kind", ["comment", "note"]).eq("author", "owner")),
      ]);
      const facts = [brand.facts, brand.contact, ...(comments as { body: string; kind: string }[]).map((c) => (c.kind === "note" ? answeredText([c.body]) : c.body))].join("\n");
      return {
        id: row.id, workspace_id: row.workspace_id, format: row.format, status: row.status, current_version: row.current_version, posted_at: row.posted_at,
        run: { status: row.runs.status, pause_reason: row.runs.pause_reason, facts, blocked: (industry as { blocked_phrases: string[] }).blocked_phrases, goal: row.runs.goal, direction: row.runs.direction, brand_snapshot: brand },
      };
    },
    versions: async (id) => (await must(db.from("content_versions").select("version, body").eq("content_item_id", id))) as { version: number; body: Body }[],
    async addVersion(item, version, body) {
      await must(db.from("content_versions").insert({ workspace_id: item.workspace_id, content_item_id: item.id, version, body, author: "owner" }));
    },
    async removeVersion(id, version) {
      await must(db.from("content_versions").delete().eq("content_item_id", id).eq("version", version));
    },
    async update(id, expected, patch) {
      const rows = await must(db.from("content_items").update(patch).eq("id", id).eq("current_version", expected).select("id"));
      return (rows as unknown[]).length === 1;
    },
    async addDecision(item, version, decision, note, userId) {
      await must(db.from("approvals").insert({ workspace_id: item.workspace_id, content_item_id: item.id, version, decision, note, decided_by: userId }));
    },
    async schedule(item, at) {
      await must(db.from("calendar_events").upsert({ workspace_id: item.workspace_id, content_item_id: item.id, scheduled_for: at }, { onConflict: "content_item_id" }));
    },
    async setPosted(id, at) {
      await must(db.from("content_items").update({ posted_at: at }).eq("id", id));
    },
    async unschedule(id) {
      await must(db.from("calendar_events").delete().eq("content_item_id", id));
    },
  };
}
