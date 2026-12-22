import { createClient } from "@supabase/supabase-js";
import { checkAgents, readAgents, readMarkdown, STAGES } from "../lib/agent-file";
import { industries } from "../seed/industries";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Fill in NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");

  const file = readAgents();
  const problems = checkAgents(file, readMarkdown());
  if (problems.length) throw new Error(`agents-and-skills-44 has problems:\n${problems.join("\n")}`);

  const db = createClient(url, key, { auth: { persistSession: false } });
  const run = async (what: string, q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    if (error) throw new Error(`${what}: ${error.message}`);
  };
  // Agents run stage by stage. Inside a stage they keep the file's order, with industry guides after the
  // general ones and industry reviewers before them.
  const order = (a: (typeof file)[number], i: number) => STAGES.indexOf(a.stage as never) * 100 + i;
  const agents = file.map((a, i) => ({ slug: a.id, name: a.name, role: a.job, stage: a.stage, runs_when: a.when, core: a.core, sort: order(a, i) }));
  const skills = file.flatMap((a) => a.skills.map((s, i) => ({ slug: s.name, how: s.how, sort: i })));
  const links = file.flatMap((a) => a.skills.map((s) => ({ agent_slug: a.id, skill_slug: s.name })));

  await run("industries", db.from("industries").upsert(industries));
  await run("agents", db.from("agents").upsert(agents));
  await run("skills", db.from("skills").upsert(skills));
  await run("agent_skills", db.from("agent_skills").upsert(links));
  const list = (x: string[]) => `(${x.map((s) => `"${s}"`).join(",")})`;
  await run("old agents", db.from("agents").delete().not("slug", "in", list(agents.map((a) => a.slug))));

  const count = async (table: string) => {
    const { count: n, error } = await db.from(table).select("*", { count: "exact", head: true });
    if (error) throw new Error(`${table}: ${error.message}`);
    return n;
  };
  const [a, s, l] = await Promise.all([count("agents"), count("skills"), count("agent_skills")]);
  console.log(`In the database now: ${a} agents, ${s} skills, ${l} links between them.`);
  if (a !== 44 || s !== 440 || l !== 440) throw new Error("Expected 44 agents, 440 skills and 440 links.");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
