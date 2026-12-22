import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migrations in a local Postgres. Only Supabase's own objects are stood in for.
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const db = new PGlite();
const wsOf: Record<string, string> = {};
let runB = "";

const WORKSPACE_TABLES = [
  "workspace_members", "brands", "runs", "run_steps", "messages", "content_items", "content_versions", "approvals", "calendar_events", "decision_log",
];

async function as<T = Record<string, unknown>>(role: string, uid: string | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
const saveBrand = (uid: string, name: string) =>
  as<{ save_brand: string }>("authenticated", uid, "select public.save_brand($1,'hospitality','Goa','Three rooms by the river','Call us','Warm')", [name]);

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create publication supabase_realtime;
  `);
  // Supabase projects may grant everything on new tables by default. The migrations must undo that.
  await db.exec("alter default privileges in schema public grant all on tables to anon, authenticated, service_role");
  for (const f of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));

  await db.exec(`insert into industries (slug, name, is_ready) values ('hospitality','Hospitality',true), ('fintech','Fintech',false)`);
  await db.exec(`insert into agents (slug, name, role, stage, runs_when, core) values ('w','W','r','create','always',true)`);
  await db.exec(`insert into skills (slug, how) values ('s','Do it')`);
  await db.exec(`insert into agent_skills values ('w','s')`);
  for (const [uid, name] of [[A, "A stays"], [B, "B stays"]]) {
    await db.query("insert into auth.users values ($1, $2)", [uid, `${name}@example.com`]);
    const ws = (await saveBrand(uid, name))[0].save_brand;
    wsOf[uid] = ws;
    const run = (await db.query<{ id: string }>("insert into runs (workspace_id, goal, post_from, post_until, brand_snapshot) values ($1,'goal','2027-01-01','2027-01-07','{}') returning id", [ws])).rows[0].id;
    if (uid === B) runB = run;
    await db.query("insert into run_steps (workspace_id, run_id, step_key, stage) values ($1,$2,'coordinate','coordinate')", [ws, run]);
    await db.query("insert into messages (workspace_id, run_id, author, body) values ($1,$2,'system','hello')", [ws, run]);
    const item = (await db.query<{ id: string }>("insert into content_items (workspace_id, run_id, item_key, format, body) values ($1,$2,'item-1','post','{}') returning id", [ws, run])).rows[0].id;
    await db.query("insert into content_versions (workspace_id, content_item_id, version, body, author) values ($1,$2,1,'{}','agent')", [ws, item]);
    await db.query("insert into approvals (workspace_id, content_item_id, version, decision) values ($1,$2,1,'approved')", [ws, item]);
    await db.query("insert into calendar_events (workspace_id, content_item_id, scheduled_for) values ($1,$2,now())", [ws, item]);
    await db.query("insert into decision_log (workspace_id, run_id, decision, reason, decided_by) values ($1,$2,'d','r','x')", [ws, run]);
  }
});

describe("Row Level Security", () => {
  it("is on for all 16 tables", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r'");
    expect(rows).toHaveLength(16);
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
  });

  it.each(WORKSPACE_TABLES)("user A sees only their own rows in %s", async (t) => {
    const rows = await as<{ workspace_id: string }>("authenticated", A, `select workspace_id from ${t}`);
    expect(rows).toEqual([{ workspace_id: wsOf[A] }]);
    expect(await as("authenticated", A, `select 1 from ${t} where workspace_id = $1`, [wsOf[B]])).toEqual([]);
  });

  it("user A sees only their own workspace and profile", async () => {
    expect(await as("authenticated", A, "select id from workspaces")).toEqual([{ id: wsOf[A] }]);
    expect(await as("authenticated", A, "select id from profiles")).toEqual([{ id: A }]);
  });

  it("signed-out visitors can read nothing", async () => {
    for (const t of [...WORKSPACE_TABLES, "profiles", "workspaces", "agents", "skills", "industries", "agent_skills"])
      await expect(as("anon", null, `select 1 from ${t}`), t).rejects.toThrow(/permission denied/);
  });

  it("users cannot write to any table directly", async () => {
    for (const t of [...WORKSPACE_TABLES, "workspaces", "profiles", "agents", "skills", "industries", "agent_skills"]) {
      await expect(as("authenticated", A, `delete from ${t}`), t).rejects.toThrow(/permission denied/);
      await expect(as("authenticated", A, `insert into ${t} default values`), t).rejects.toThrow(/permission denied/);
    }
    await expect(as("authenticated", A, "update runs set call_limit = 999")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", A, "update agents set name = 'x'")).rejects.toThrow(/permission denied/);
  });

  it("users can read agents and skills", async () => {
    expect(await as("authenticated", A, "select slug from agents")).toHaveLength(1);
    expect(await as("authenticated", A, "select slug from skills")).toHaveLength(1);
  });

  it("users cannot call the engine's functions", async () => {
    for (const call of [
      `claim_run('${runB}', gen_random_uuid(), 60)`, `release_run('${runB}', gen_random_uuid())`, `reserve_call('${runB}', gen_random_uuid())`,
      `settle_call('${runB}', true, 0)`, `redirect_run('${runB}', 'x')`,
    ])
      await expect(as("authenticated", A, `select * from public.${call}`), call).rejects.toThrow(/permission denied/);
  });
});

describe("save_brand", () => {
  it("updates the same workspace the second time and never touches another", async () => {
    expect((await saveBrand(A, "A renamed"))[0].save_brand).toBe(wsOf[A]);
    expect(await as("authenticated", B, "select name from brands")).toEqual([{ name: "B stays" }]);
  });
  it("refuses signed-out callers and industries that are not ready", async () => {
    await expect(as("anon", null, "select public.save_brand('x','hospitality','','f','','')")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", A, "select public.save_brand('x','fintech','','f','','')")).rejects.toThrow(/not ready/);
  });
});

describe("engine functions", () => {
  const T1 = "00000000-0000-4000-8000-000000000001";
  const T2 = "00000000-0000-4000-8000-000000000002";
  const svc = <T = Record<string, unknown>>(sql: string) => as<T>("service_role", null, sql);

  it("lets one request at a time work on a run and stops at the call limit", async () => {
    expect(await svc(`select id from claim_run('${runB}','${T1}',60)`)).toHaveLength(1);
    expect(await svc(`select id from claim_run('${runB}','${T2}',60)`)).toHaveLength(0);
    expect(await svc(`select reserve_call('${runB}','${T2}') ok`)).toEqual([{ ok: false }]);
    for (let i = 0; i < 12; i++) expect(await svc(`select reserve_call('${runB}','${T1}') ok`)).toEqual([{ ok: true }]);
    expect(await svc(`select reserve_call('${runB}','${T1}') ok`)).toEqual([{ ok: false }]);
    await svc(`select settle_call('${runB}', true, 0)`);
    await svc(`select settle_call('${runB}', false, 500)`);
    expect(await svc(`select calls_used, tokens_used from runs where id = '${runB}'`)).toEqual([{ calls_used: 11, tokens_used: 500 }]);
  });

  it("refuses a redirect without enough calls, and otherwise starts a new epoch", async () => {
    expect(await svc(`select redirect_run('${runB}','new') ok`)).toEqual([{ ok: false }]);
    await svc(`update runs set calls_used = 5, status = 'paused', pause_reason = 'owner' where id = '${runB}'`);
    expect(await svc(`select redirect_run('${runB}','new') ok`)).toEqual([{ ok: true }]);
    expect(await svc(`select epoch, status, direction from runs where id = '${runB}'`)).toEqual([{ epoch: 1, status: "running", direction: "new" }]);
  });
});
