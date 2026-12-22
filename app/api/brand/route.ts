import { z } from "zod";
import { saveProfile } from "@/lib/brand";
import { profileSchema, readProfile } from "@/lib/profile";
import { apiBrand, fail } from "@/lib/api";
import { userClient } from "@/lib/supabase/server";

const Patch = profileSchema.partial().extend({
  name: z.string().trim().min(1, "Enter your business name.").max(120, "Keep the name under 120 characters.").optional(),
  industry: z.string().optional(),
});

/** Autosave. Sends only what changed, and keeps the rest. */
export async function PATCH(req: Request) {
  const brand = await apiBrand();
  if (!brand) return fail("Log in again to save.", 401);
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail(p.error.issues[0]?.message ?? "That could not be saved.", 400);
  const { name = brand.name, industry = brand.industry_slug, ...patch } = p.data;
  const db = await userClient();
  if (industry !== brand.industry_slug && !(await db.from("industries").select("slug").eq("slug", industry).eq("is_ready", true).maybeSingle()).data) return fail("Choose an industry from the list.", 400);
  if (patch.logo && !(await db.from("media").select("id").eq("id", patch.logo).eq("workspace_id", brand.workspace_id).eq("kind", "image").maybeSingle()).data) return fail("That logo was not found.", 400);
  try {
    await saveProfile(brand.workspace_id, { name, industry }, { ...readProfile(brand.profile), ...patch });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Profile not saved", e);
    return fail("Your changes could not be saved. Try again.", 500);
  }
}
