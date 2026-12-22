import { z } from "zod";
import { apiBrand, fail } from "@/lib/api";
import { ALBUMS, MEDIA_FIELDS, type Album } from "@/lib/media";
import { findMedia } from "@/lib/media-store";
import { readProfile } from "@/lib/profile";
import { adminClient, getUserId, userClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };
const Patch = z.object({
  label: z.string().trim().max(160, "Keep the label under 160 characters.").optional(),
  album: z.enum(Object.keys(ALBUMS) as [Album, ...Album[]]).optional(),
  favourite: z.boolean().optional(),
});

/** Sends the file only to someone who may see it. Both the row and the file are read as that person. */
export async function GET(req: Request, { params }: Ctx) {
  const media = (await getUserId()) ? await findMedia((await params).id) : null;
  if (!media) return fail("File not found", 404);
  const small = new URL(req.url).searchParams.get("size") === "thumb" && media.thumb_path;
  const { data, error } = await (await userClient()).storage.from("media").download(small || media.path);
  if (error) return fail("The file could not be opened. Try again.", 502);
  return new Response(data, {
    headers: { "Content-Type": small ? "image/webp" : media.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const media = (await getUserId()) ? await findMedia((await params).id) : null;
  if (!media) return fail("File not found", 404);
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail(p.error.issues[0]?.message ?? "That did not work.", 400);
  if (p.data.album && (media.kind === "pdf") !== (p.data.album === "documents") && media.kind === "pdf") return fail("PDFs stay in the Documents album.", 400);
  const { data, error } = await adminClient().from("media").update(p.data).eq("id", media.id).select(MEDIA_FIELDS).single();
  return error ? fail("That could not be saved. Try again.", 500) : Response.json(data);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const media = (await getUserId()) ? await findMedia((await params).id) : null;
  if (!media) return fail("File not found", 404);
  const db = adminClient();
  const { error } = await db.storage.from("media").remove([media.path, ...(media.thumb_path ? [media.thumb_path] : [])]);
  if (error) return fail("The file could not be deleted. Try again.", 500);
  const gone = await db.from("media").delete().eq("id", media.id);
  if (gone.error) return fail("The file could not be deleted. Try again.", 500);
  const brand = await apiBrand();
  if (brand && readProfile(brand.profile).logo === media.id) await db.from("brands").update({ profile: { ...readProfile(brand.profile), logo: null } }).eq("workspace_id", media.workspace_id);
  return Response.json({ ok: true });
}
