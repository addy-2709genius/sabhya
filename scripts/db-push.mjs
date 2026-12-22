// Applies supabase/migrations to the project in SUPABASE_DB_URL, using the Supabase CLI.
import { spawnSync } from "node:child_process";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("Fill in SUPABASE_DB_URL in .env.local first (Supabase: Connect > Session pooler).");
  process.exit(1);
}
const r = spawnSync("npx", ["--yes", "supabase@3.7.0", "db", "push", "--db-url", url], { stdio: "inherit" });
process.exit(r.status ?? 1);
