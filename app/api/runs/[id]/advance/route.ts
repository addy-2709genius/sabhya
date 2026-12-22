import { advance } from "@/lib/engine/advance";
import { supabaseStore } from "@/lib/engine/store";
import { canSeeRun } from "@/lib/runs";
import { adminClient } from "@/lib/supabase/server";

// One step can include two rate-limit waits and up to four provider requests.
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await canSeeRun(id))) return Response.json({ error: "Run not found" }, { status: 404 });
  return Response.json({ result: await advance(id, supabaseStore(adminClient())) });
}
