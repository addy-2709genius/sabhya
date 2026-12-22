// Checks data isolation on the real Supabase project, through its public API.
// Creates two temporary users and deletes them afterwards, even if a check fails.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const TABLES = [
  "workspace_members", "brands", "runs", "run_steps", "messages", "content_items", "content_versions", "approvals", "calendar_events", "decision_log",
  "media", "brand_facts", "helper_calls",
];
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) failed++;
};

async function main() {
  if (!url || !anonKey || !secret) throw new Error("Fill in the Supabase values in .env.local first.");
  const admin = createClient(url, secret, opts);
  const users: { id: string; ws: string; db: SupabaseClient }[] = [];
  const created: string[] = [];
  const files: string[] = [];
  const must = async <T>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data as NonNullable<T>;
  };

  try {
    for (const n of ["a", "b"]) {
      const email = `sabhya-test-${n}-${randomUUID()}@example.com`;
      const password = randomUUID();
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      created.push(data.user.id);
      const db = createClient(url, anonKey, opts);
      const login = await db.auth.signInWithPassword({ email, password });
      if (login.error) throw login.error;
      const ws = (await must(
        db.rpc("create_sabha", { p_name: `Test ${n}`, p_industry: "hospitality" }),
      )) as string;
      const base = { workspace_id: ws };
      const run = await must(admin.from("runs").insert({ ...base, goal: "test", post_from: "2027-01-01", post_until: "2027-01-02", brand_snapshot: {}, status: "paused" }).select("id").single());
      await must(admin.from("run_steps").insert({ ...base, run_id: run.id, step_key: "coordinate", stage: "coordinate" }));
      await must(admin.from("messages").insert({ ...base, run_id: run.id, author: "system", body: "test" }));
      const item = await must(admin.from("content_items").insert({ ...base, run_id: run.id, item_key: "item-1", format: "post", body: {} }).select("id").single());
      await must(admin.from("content_versions").insert({ ...base, content_item_id: item.id, version: 1, body: {}, author: "agent" }));
      await must(admin.from("approvals").insert({ ...base, content_item_id: item.id, version: 1, decision: "approved" }));
      await must(admin.from("calendar_events").insert({ ...base, content_item_id: item.id, scheduled_for: new Date().toISOString() }));
      await must(admin.from("decision_log").insert({ ...base, run_id: run.id, decision: "x", reason: "x", decided_by: "x" }));
      const path = `${ws}/photo.webp`;
      const file = await admin.storage.from("media").upload(path, new Blob([`photo of ${n}`], { type: "image/webp" }), { contentType: "image/webp" });
      if (file.error) throw file.error;
      files.push(path);
      await must(admin.from("media").insert({ ...base, kind: "image", album: "rooms", name: "x", path, mime: "image/webp", bytes: 9, rights_confirmed_at: new Date().toISOString() }));
      await must(admin.from("brand_facts").insert({ ...base, key: "k", section: "about", text: `Fact of ${n}`, source: "owner" }));
      await must(admin.from("helper_calls").insert({ ...base, kind: "suggest" }));
      users.push({ id: data.user.id, ws, db });
    }

    const [a, b] = users;
    for (const t of TABLES) {
      const { data, error } = await a.db.from(t).select("workspace_id");
      check(`A reads only A's ${t}`, !error && data!.length > 0 && data!.every((r) => r.workspace_id === a.ws), error?.message ?? JSON.stringify(data));
      const other = await a.db.from(t).select("workspace_id").eq("workspace_id", b.ws);
      check(`A cannot read B's ${t}`, !other.error && other.data!.length === 0, other.error?.message);
    }
    const ws = await a.db.from("workspaces").select("id");
    check("A sees one workspace", ws.data?.length === 1 && ws.data[0].id === a.ws);
    const profiles = await a.db.from("profiles").select("id");
    check("A sees one profile", profiles.data?.length === 1 && profiles.data[0].id === a.id);
    check("A cannot change a run", Boolean((await a.db.from("runs").update({ call_limit: 99 }).eq("workspace_id", b.ws)).error));
    check("A cannot change an agent", Boolean((await a.db.from("agents").update({ name: "x" }).neq("slug", "")).error));
    check("A cannot call engine functions", Boolean((await a.db.rpc("redirect_run", { p_run: randomUUID(), p_direction: "x" })).error));
    const anon = createClient(url, anonKey, opts);
    // Photos. A can open A's file, and nobody else's, by any route Storage offers.
    const box = (db: SupabaseClient) => db.storage.from("media");
    const mine = await box(a.db).download(`${a.ws}/photo.webp`);
    check("A opens A's photo", (await mine.data?.text()) === "photo of a", mine.error?.message);
    check("A cannot open B's photo", Boolean((await box(a.db).download(`${b.ws}/photo.webp`)).error));
    check("A cannot make a link to B's photo", Boolean((await box(a.db).createSignedUrl(`${b.ws}/photo.webp`, 60)).error));
    check("A cannot list B's photos", ((await box(a.db).list(b.ws)).data ?? []).length === 0);
    check("A cannot add a file to B's folder", Boolean((await box(a.db).upload(`${b.ws}/bad.webp`, new Blob(["x"], { type: "image/webp" }), { contentType: "image/webp" })).error));
    await box(a.db).remove([`${b.ws}/photo.webp`]);
    check("A cannot delete B's photo", (await (await box(admin).download(`${b.ws}/photo.webp`)).data?.text()) === "photo of b");
    check("signed-out visitor cannot open a photo", Boolean((await box(anon).download(`${a.ws}/photo.webp`)).error));
    const open = await fetch(`${url}/storage/v1/object/public/media/${a.ws}/photo.webp`);
    check("photos have no public address", !open.ok, String(open.status));
    for (const t of [...TABLES, "workspaces", "profiles", "agents", "skills", "industries", "agent_skills"]) {
      const { data, error } = await anon.from(t).select("*").limit(1);
      check(`signed-out visitor cannot read ${t}`, Boolean(error) || data!.length === 0);
    }
  } finally {
    if (files.length) await admin.storage.from("media").remove(files);
    // Deleting a user removes their workspace and everything in it.
    for (const id of created) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) console.error(`Could not delete temporary user ${id}: ${error.message}`);
    }
  }
  console.log(failed ? `\n${failed} check(s) failed.` : "\nAll live isolation checks passed. Temporary users deleted.");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
