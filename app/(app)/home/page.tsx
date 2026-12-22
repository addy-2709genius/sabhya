import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/dates";
import { requireBrand, userClient } from "@/lib/supabase/server";
import { GoalForm } from "./form";

export const metadata: Metadata = { title: "Home" };

const STATUS: Record<string, string> = { running: "Not finished", paused: "Paused", completed: "Drafts ready" };

export default async function Home() {
  if (!(await requireBrand())) redirect("/setup");
  const db = await userClient();
  const [runs, agents, skills] = await Promise.all([
    db.from("runs").select("id, goal, status, post_from, post_until, created_at").order("created_at", { ascending: false }).limit(10),
    db.from("agents").select("*", { count: "exact", head: true }),
    db.from("skills").select("*", { count: "exact", head: true }),
  ]);
  if (runs.error) throw new Error(runs.error.message);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1>What do you want to plan?</h1>
      {agents.count ? (
        <>
          <GoalForm />
          <p className="mt-4 text-[0.9375rem] text-muted"><Link href="/library" className="link">{agents.count} agents and {skills.count} skills</Link> are available. Agents do not search the web or publish to social media.</p>
        </>
      ) : (
        <p role="alert" className="mt-6 border-l-2 border-alert pl-3 text-alert">The database has no agents yet. Run “npm run db:seed”, then reload this page.</p>
      )}
      <section aria-labelledby="recent" className="mt-14">
        <h2 id="recent">Recent runs</h2>
        {runs.data.length ? (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {runs.data.map((r) => (
              <li key={r.id}>
                <Link href={`/runs/${r.id}`} className="block py-4 hover:text-green sm:flex sm:items-baseline sm:justify-between sm:gap-6">
                  <span className="block min-w-0 break-words font-medium">{r.goal}</span>
                  <span className="block shrink-0 text-[0.9375rem] text-muted">{STATUS[r.status]}, {formatDate(r.post_from)} to {formatDate(r.post_until)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 border-t border-line pt-4 text-muted">No runs yet. Your first one will appear here and stay saved.</p>
        )}
      </section>
    </main>
  );
}
