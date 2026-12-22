import { createClient } from "@supabase/supabase-js";
import { checkTeam, readTeam } from "../lib/team";
import { industries } from "../seed/industries";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Fill in NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");

  const team = readTeam();
  const problems = checkTeam();
  if (problems.length) throw new Error(`The team folder has problems:\n${problems.join("\n")}`);

  const db = createClient(url, key, { auth: { persistSession: false } });
  const run = async (what: string, q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    if (error) throw new Error(`${what}: ${error.message}`);
  };
  // The database copy is for the library page. The engine reads the files. Every agent works in every campaign,
  // so the two columns that chose between the old 44 hold the same value for all.
  const agents = team.map((a) => ({ slug: a.slug, name: a.name, role: a.role, stage: a.stage, runs_when: "always", core: true, sort: a.sort }));
  const skills = team.flatMap((a) => a.skills.map((s, i) => ({ slug: s.slug, how: s.how, sort: i })));
  const links = team.flatMap((a) => a.skills.map((s) => ({ agent_slug: a.slug, skill_slug: s.slug })));

  await run("industries", db.from("industries").upsert(industries));
  await run("agents", db.from("agents").upsert(agents));
  await run("skills", db.from("skills").upsert(skills));
  await run("agent_skills", db.from("agent_skills").upsert(links));
  const list = (x: string[]) => `(${x.map((s) => `"${s}"`).join(",")})`;
  await run("old agents", db.from("agents").delete().not("slug", "in", list(agents.map((a) => a.slug))));
  await run("old skills", db.from("skills").delete().not("slug", "in", list(skills.map((s) => s.slug))));

  const count = async (table: string) => {
    const { count: n, error } = await db.from(table).select("*", { count: "exact", head: true });
    if (error) throw new Error(`${table}: ${error.message}`);
    return n;
  };
  const [a, s, l] = await Promise.all([count("agents"), count("skills"), count("agent_skills")]);
  console.log(`In the database now: ${a} agents, ${s} skills, ${l} links between them.`);
  if (a !== 5 || s !== 40 || l !== 40) throw new Error("Expected 5 agents, 40 skills and 40 links.");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
