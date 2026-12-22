import { z } from "zod";
import { fail } from "@/lib/api";
import { designSchema } from "@/lib/design";
import { reelSchema } from "@/lib/reel";
import { loadStudio, saveDesign } from "@/lib/studio";
import { getUserId } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };
const Save = z.union([z.object({ image: designSchema }).strict(), z.object({ reel: reelSchema }).strict()]);

export async function GET(_req: Request, { params }: Ctx) {
  const studio = (await getUserId()) ? await loadStudio((await params).id) : null;
  return studio ? Response.json(studio) : fail("Draft not found", 404);
}

export async function PATCH(req: Request, { params }: Ctx) {
  if (!(await getUserId())) return fail("Log in again.", 401);
  const body = await req.json().catch(() => null);
  const p = Save.safeParse(body);
  if (!p.success) {
    const why = (body && "reel" in body ? z.object({ reel: reelSchema }) : z.object({ image: designSchema })).safeParse(body);
    return fail(why.error?.issues[0]?.message ?? "That design could not be read.", 400);
  }
  const out = await saveDesign((await params).id, p.data);
  return "refused" in out ? fail(out.refused, out.refused === "Draft not found" ? 404 : 409) : Response.json(out);
}
