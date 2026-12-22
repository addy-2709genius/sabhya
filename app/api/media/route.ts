import sharp from "sharp";
import { apiBrand, fail } from "@/lib/api";
import { isAlbum, LIMITS, MEDIA_FIELDS, refuse, size, sniff } from "@/lib/media";
import { adminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Stores one file. Photos are made smaller and lose hidden details such as GPS position. What they show is not changed. */
export async function POST(req: Request) {
  const brand = await apiBrand();
  if (!brand) return fail("Log in again to upload.", 401);
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.image + 1_000_000) return fail(`This file is too big. The limit is ${size(LIMITS.image)}.`, 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return fail("Choose a file to upload.", 400);
  if (form.get("rights") !== "yes") return fail("Confirm that you have the right to use this file.", 400);
  const album = form.get("album");
  if (!isAlbum(album)) return fail("Choose an album.", 400);
  const input = Buffer.from(await file.arrayBuffer());
  const type = sniff(input);
  const problem = refuse(type, input.length);
  if (problem) return fail(problem, 400);
  if (type === "application/pdf" && album !== "documents") return fail("Put PDFs in the Documents album.", 400);

  const db = adminClient();
  const ws = brand.workspace_id;
  const used = await db.from("media").select("bytes").eq("workspace_id", ws);
  if (used.error) return fail("The upload could not be saved. Try again.", 500);
  if (used.data.length >= LIMITS.files) return fail(`You have reached ${LIMITS.files} files. Delete some you no longer need.`);

  let body = input;
  let thumb: Buffer | null = null;
  let mime: string = type!;
  let width: number | null = null;
  let height: number | null = null;
  if (type !== "application/pdf") {
    try {
      const image = sharp(input, { limitInputPixels: 80_000_000 }).rotate();
      const out = await image.clone().resize(LIMITS.side, LIMITS.side, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
      ({ width, height } = out.info);
      body = out.data;
      mime = "image/webp";
      thumb = await image.resize(LIMITS.thumb, LIMITS.thumb, { fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
    } catch {
      return fail("This photo could not be opened. It may be damaged. Try saving it again as a JPG.", 400);
    }
    if (Math.min(width!, height!) < LIMITS.minSide && album !== "logo") return fail(`This photo is very small (${width} by ${height}). Use one that is at least ${LIMITS.minSide} pixels on each side.`, 400);
  }
  if (used.data.reduce((n, m) => n + m.bytes, 0) + body.length > LIMITS.total) return fail(`Your ${size(LIMITS.total)} of storage is full. Delete some files first.`);

  const id = crypto.randomUUID();
  const path = `${ws}/${id}.${mime === "application/pdf" ? "pdf" : "webp"}`;
  const thumbPath = thumb && `${ws}/${id}-small.webp`;
  const box = db.storage.from("media");
  const sent = await Promise.all([box.upload(path, body, { contentType: mime }), ...(thumb ? [box.upload(thumbPath!, thumb, { contentType: "image/webp" })] : [])]);
  const row = sent.some((s) => s.error)
    ? null
    : await db.from("media").insert({
        id, workspace_id: ws, kind: thumb ? "image" : "pdf", album, name: file.name.slice(0, 160) || "File", path, thumb_path: thumbPath, mime,
        bytes: body.length + (thumb?.length ?? 0), width, height, rights_confirmed_at: new Date().toISOString(),
      }).select(MEDIA_FIELDS).single();
  if (!row || row.error) {
    console.error("Upload failed", sent.find((s) => s.error)?.error?.message ?? row?.error?.message);
    await box.remove([path, ...(thumbPath ? [thumbPath] : [])]);
    return fail("The upload could not be saved. Try again.", 500);
  }
  return Response.json(row.data);
}
