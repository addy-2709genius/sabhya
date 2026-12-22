import type { Metadata } from "next";
import Link from "next/link";
import { whenText } from "@/lib/engine/select";
import type { Agent } from "@/lib/engine/types";
import { filterAgents, STAGE_NAMES, WHEN_KINDS } from "@/lib/library";
import { Page } from "@/components/ui";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agents and skills" };

type Row = Agent & { first_run_at: string | null; agent_skills: { skills: { slug: string; how: string; sort: number } }[] };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default async function Library({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = { q: first(sp.q).trim().slice(0, 100), stage: first(sp.stage), when: first(sp.when), run: first(sp.run) };
  const db = await userClient();
  const [rows, agentCount, skillCount] = await Promise.all([
    db.from("agents").select("slug, name, role, stage, runs_when, core, sort, first_run_at, agent_skills(skills(slug, how, sort))").order("sort"),
    db.from("agents").select("*", { count: "exact", head: true }),
    db.from("skills").select("*", { count: "exact", head: true }),
  ]);
  for (const r of [rows, agentCount, skillCount]) if (r.error) throw new Error(r.error.message);
  const all = (rows.data as unknown as Row[]).map(({ agent_skills: s, ...a }) => ({ ...a, skills: s.map((x) => x.skills).sort((x, y) => x.sort - y.sort) }));
  const shown = filterAgents(all, f);
  const filtered = Object.values(f).some(Boolean);

  return (
    <Page width="max-w-4xl">
      <h1>Agents and skills</h1>
      <p className="mt-2 text-muted">{agentCount.count} agents with {skillCount.count} skills. Each agent is given only its own skills.</p>

      <form className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto]" role="search">
        <div>
          <label htmlFor="q" className="font-medium">Search</label>
          <input id="q" name="q" type="search" maxLength={100} defaultValue={f.q} placeholder="Price, headline, hashtags" className="field mt-1.5" />
        </div>
        <Select name="stage" label="Stage" value={f.stage} options={Object.entries(STAGE_NAMES)} />
        <Select name="when" label="Runs for" value={f.when} options={Object.entries(WHEN_KINDS)} />
        <Select name="run" label="Run type" value={f.run} options={[["quick", "Quick and full runs"], ["full", "Full runs only"]]} />
        <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-4">
          <button className="btn btn-main">Show</button>
          {filtered && <Link href="/library" className="btn">Clear</Link>}
        </div>
      </form>

      <p role="status" className="mt-6 text-[0.9375rem] text-muted">{plural(shown.length, "agent")} and {plural(shown.reduce((n, a) => n + a.hits.length, 0), "skill")} {filtered ? "match" : "shown"}.</p>
      {shown.length ? (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {shown.map((a) => (
            <li key={a.slug} className="py-5">
              <h2>{a.name}</h2>
              <p>{a.role}</p>
              <p className="mt-1 text-[0.9375rem] text-muted">
                {STAGE_NAMES[a.stage]}. {whenText(a.runs_when)}. {a.core ? "Quick and full runs" : "Full runs"}. {a.first_run_at ? "Has worked with real AI." : "Not used with real AI yet."}
              </p>
              <details open={Boolean(f.q)} className="mt-2">
                <summary className="link min-h-11 cursor-pointer content-center text-[0.9375rem]">{a.hits.length === a.skills.length ? `${a.skills.length} skills` : `${a.hits.length} of ${a.skills.length} skills match`}</summary>
                <dl className="mt-1 space-y-2">
                  {a.hits.map((s) => (
                    <div key={s.slug} className="sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-4">
                      <dt className="break-words font-medium">{s.slug}</dt>
                      <dd>{s.how}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 border-t border-line pt-4 text-muted">{all.length ? "No agent or skill matches. Try a shorter word or clear the filters." : "The database has no agents yet. Run “npm run db:seed”, then reload this page."}</p>
      )}
    </Page>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <div>
      <label htmlFor={name} className="font-medium">{label}</label>
      <select id={name} name={name} defaultValue={value} className="field mt-1.5">
        <option value="">All</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </div>
  );
}
