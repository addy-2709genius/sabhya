import { z } from "zod";
import { apiBrand, fail } from "@/lib/api";
import { adminClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid()).min(1).max(300);
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm"), ids }),
  z.object({ action: z.literal("unconfirm"), ids }),
  z.object({ action: z.literal("remove"), ids }),
  z.object({ action: z.literal("edit"), id: z.uuid(), text: z.string().trim().min(1, "Write the fact, or remove it.").max(400, "Keep it under 400 characters.") }),
]);

export async function POST(req: Request) {
  const brand = await apiBrand();
  if (!brand) return fail("Log in again.", 401);
  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail(p.error.issues[0]?.message ?? "That did not work.", 400);
  const a = p.data;
  const facts = adminClient().from("brand_facts");
  const now = new Date().toISOString();
  // Every change is limited to the caller's own workspace. Typed facts are edited and removed where they were typed.
  const { error } =
    a.action === "edit"
      ? await facts.update({ text: a.text, confirmed_at: now }).eq("workspace_id", brand.workspace_id).eq("source", "document").eq("id", a.id)
      : a.action === "remove"
        ? await facts.delete().eq("workspace_id", brand.workspace_id).eq("source", "document").in("id", a.ids)
        : await facts.update({ confirmed_at: a.action === "confirm" ? now : null }).eq("workspace_id", brand.workspace_id).in("id", a.ids);
  return error ? fail("That could not be saved. Try again.", 500) : Response.json({ ok: true });
}
