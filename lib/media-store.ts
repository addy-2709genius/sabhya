import "server-only";
import { MEDIA_FIELDS, type Media } from "./media";
import { userClient } from "./supabase/server";

export type MediaRow = Media & { workspace_id: string; path: string; thumb_path: string | null };
const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** Both read as the signed-in user, so another company's files are never found. */
export async function listMedia(workspace: string): Promise<Media[]> {
  const { data, error } = await (await userClient()).from("media").select(MEDIA_FIELDS).eq("workspace_id", workspace).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as Media[];
}
export async function findMedia(id: string): Promise<MediaRow | null> {
  if (!isUuid(id)) return null;
  const { data } = await (await userClient()).from("media").select(`${MEDIA_FIELDS}, workspace_id, path, thumb_path`).eq("id", id).maybeSingle();
  return data as MediaRow | null;
}
