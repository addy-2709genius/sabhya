import "server-only";
import { adminClient, userClient } from "./supabase/server";
import { factsFrom, type Profile, type SavedFact } from "./profile";

export type FactRow = SavedFact & { id: string; source: "owner" | "document"; media_id: string | null; sort: number };

/** Reads as the signed-in user, so Row Level Security applies. */
export async function loadFacts(workspace: string): Promise<FactRow[]> {
  const { data, error } = await (await userClient()).from("brand_facts")
    .select("id, key, section, text, source, media_id, confirmed_at, sort").eq("workspace_id", workspace).order("sort").order("created_at");
  if (error) throw new Error(error.message);
  return data as FactRow[];
}

/** Saves the profile, then keeps the owner's statements in step with it. Call only after checking access. */
export async function saveProfile(workspace: string, brand: { name: string; industry: string }, profile: Profile) {
  const db = adminClient();
  const saved = await db.from("brands").update({ name: brand.name, industry_slug: brand.industry, profile, updated_at: new Date().toISOString() }).eq("workspace_id", workspace);
  if (saved.error) throw new Error(saved.error.message);
  const old = await db.from("brand_facts").select("key, text").eq("workspace_id", workspace).eq("source", "owner");
  if (old.error) throw new Error(old.error.message);
  const want = factsFrom(profile, brand.industry);
  const before = new Map(old.data.map((f) => [f.key, f.text]));
  const changed = want.map((f, sort) => ({ ...f, sort })).filter((f) => before.get(f.key) !== f.text)
    .map((f) => ({ ...f, workspace_id: workspace, source: "owner", confirmed_at: null }));
  const gone = [...before.keys()].filter((k) => !want.some((f) => f.key === k));
  if (changed.length) {
    const r = await db.from("brand_facts").upsert(changed, { onConflict: "workspace_id,key" });
    if (r.error) throw new Error(r.error.message);
  }
  if (gone.length) {
    const r = await db.from("brand_facts").delete().eq("workspace_id", workspace).eq("source", "owner").in("key", gone);
    if (r.error) throw new Error(r.error.message);
  }
}
