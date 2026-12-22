import { supabaseItemStore } from "@/lib/item-store";
import { actionSchema, applyAction } from "@/lib/items";
import { canSeeItem } from "@/lib/runs";
import { adminClient, getUserId, userClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };
const fail = (error: string, status = 409) => Response.json({ error }, { status });

/** Every saved version of one draft, newest first. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!(await canSeeItem(id))) return fail("Draft not found", 404);
  const { data, error } = await (await userClient())
    .from("content_versions").select("version, body, author, created_at").eq("content_item_id", id).order("version", { ascending: false });
  return error ? fail("The older versions could not be loaded. Try again.", 500) : Response.json(data);
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUserId();
  if (!user || !(await canSeeItem(id))) return fail("Draft not found", 404);
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "That did not work.", 400);
  try {
    const refused = await applyAction(id, parsed.data, user, supabaseItemStore(adminClient()));
    return refused ? fail(refused) : Response.json({ ok: true });
  } catch (e) {
    console.error("Draft change failed", e);
    return fail("Your change could not be saved. Try again.", 500);
  }
}
