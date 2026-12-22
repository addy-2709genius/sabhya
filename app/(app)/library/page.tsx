import type { Metadata } from "next";
import Link from "next/link";
import { readTeam } from "@/lib/team";
import type { Agent } from "@/lib/engine/types";
import { filterAgents, STAGE_NAMES } from "@/lib/library";
import { Page } from "@/components/ui";
import { userClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agents and skills" };

type Row = Agent & { first_run_at: string | null; agent_skills: { skills: { slug: string; how: string; sort: number } }[] };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const brief = (slug: string) => readTeam().find((a) => a.slug === slug);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default async function Library({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = first(sp.q).trim().slice(0, 100);
  const db = await userClient();
  const [rows, agentCount, skillCount] = await Promise.all([
    db.from("agents").select("slug, name, role, stage, sort, first_run_at, agent_skills(skills(slug, how, sort))").order("sort"),
    db.from("agents").select("*", { count: "exact", head: true }),
    db.from("skills").select("*", { count: "exact", head: true }),
  ]);
  for (const r of [rows, agentCount, skillCount]) if (r.error) throw new Error(r.error.message);
  const all = (rows.data as unknown as Row[]).map(({ agent_skills: s, ...a }) => ({ ...a, skills: s.map((x) => x.skills).sort((x, y) => x.sort - y.sort) }));
  const shown = filterAgents(all, q);
  const filtered = Boolean(q);

  return (
    <Page width="max-w-4xl">
      <h1>Agents and skills</h1>
      <p className="mt-2 text-muted">{agentCount.count} agents with {skillCount.count} skills. Each agent is given its own skills and its own part of the playbooks.</p>

      <form className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" role="search">
        <div>
          <label htmlFor="q" className="font-medium">Search</label>
          <input id="q" name="q" type="search" maxLength={100} defaultValue={q} placeholder="Price, headline, hashtags" className="field mt-1.5" />
        </div>
        <div className="flex flex-wrap gap-3">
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
                {STAGE_NAMES[a.stage]}. {a.first_run_at ? "Has worked with real AI." : "Not used with real AI yet."}
              </p>
              {brief(a.slug) && (
                <dl className="mt-3 space-y-1.5">
                  {([["Gets", brief(a.slug)!.input], ["Gives back", brief(a.slug)!.output], ["Stops", brief(a.slug)!.stops], ["Never", brief(a.slug)!.never]] as const).map(([k, v]) => (
                    <div key={k} className="sm:grid sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4"><dt className="font-medium">{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              )}
              <details open={Boolean(q)} className="mt-2">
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
