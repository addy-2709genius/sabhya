import { createClient } from "@supabase/supabase-js";
import { agents } from "../seed/agents";
import { industries } from "../seed/industries";
import { skills } from "../seed/skills";
import { checkSeed } from "../lib/seed-check";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Fill in NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");

  const problems = checkSeed(agents, skills, industries.map((i) => i.slug));
  if (problems.length) throw new Error(`Seed data has problems:\n${problems.join("\n")}`);

  const db = createClient(url, key, { auth: { persistSession: false } });
  const run = async (what: string, q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    if (error) throw new Error(`${what}: ${error.message}`);
  };

  await run("industries", db.from("industries").upsert(industries));
  await run("skills", db.from("skills").upsert(skills));
  await run("agents", db.from("agents").upsert(agents.map((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== "skills")))));
  // The mapping is rebuilt so that a skill removed from an agent here is removed there too.
  const links = agents.flatMap((a) => a.skills.map((s) => ({ agent_slug: a.slug, skill_slug: s })));
  await run("clear agent_skills", db.from("agent_skills").delete().in("agent_slug", agents.map((a) => a.slug)));
  await run("agent_skills", db.from("agent_skills").insert(links));
  console.log(`Seeded ${industries.length} industries, ${agents.length} agents, ${skills.length} skills.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
