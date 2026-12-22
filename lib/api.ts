import "server-only";
import { getUserId, userClient, type BrandRow } from "./supabase/server";

export const fail = (error: string, status = 409) => Response.json({ error }, { status });

/** The caller's own brand, or null. For API routes, which answer instead of redirecting. */
export async function apiBrand(): Promise<BrandRow | null> {
  if (!(await getUserId())) return null;
  const { data } = await (await userClient()).from("brands").select("*").order("updated_at").limit(1).maybeSingle();
  return data;
}
