import { fail } from "@/lib/api";
import type { Industry, Run } from "@/lib/engine/types";
import { askHelper, helperError } from "@/lib/helper";
import { ALBUMS } from "@/lib/media";
import { readPlan, REEL_LIMITS, REEL_SYSTEM, reelPlanProblem, reelPlanSchema, reelPrompt } from "@/lib/reel";
import { loadStudio } from "@/lib/studio";
import { getUserId, userClient } from "@/lib/supabase/server";

export const maxDuration = 300;

/** One AI call that orders the photos and writes the on-screen text. It reads the owner's labels, never the photos. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const studio = (await getUserId()) ? await loadStudio((await params).id) : null;
  if (!studio || !studio.reel) return fail("Reel not found", 404);
  const db = await userClient();
  const usable = studio.media.filter((m) => m.album !== "logo");
  const chosen = usable.filter((m) => studio.chosen.includes(m.id));
  const photos = (chosen.length >= REEL_LIMITS.minScenes ? chosen : usable).slice(0, 20);
  if (photos.length < REEL_LIMITS.minScenes) return fail(`A reel needs at least ${REEL_LIMITS.minScenes} photos. Upload more first.`);
  const { data: run, error } = await db.from("runs").select("workspace_id, goal, direction, brand_snapshot").eq("id", studio.run_id).single();
  if (error) return fail("The reel could not be planned. Try again.", 500);
  const r = run as Pick<Run, "workspace_id" | "goal" | "direction" | "brand_snapshot">;
  const industry = await db.from("industries").select("blocked_phrases").eq("slug", r.brand_snapshot.industry_slug).single();
  const blocked = (industry.data as Pick<Industry, "blocked_phrases"> | null)?.blocked_phrases ?? [];
  try {
    const { value } = await askHelper(r.workspace_id, "reel_plan", {
      system: REEL_SYSTEM, prompt: reelPrompt(r, studio.body, photos.map((m) => m.label || `${ALBUMS[m.album]}, no description`)), schema: reelPlanSchema, maxOutput: 900,
      check: (v) => reelPlanProblem(v, r, photos.length, blocked),
    });
    return Response.json(readPlan(value, photos, studio.reel.colours));
  } catch (e) {
    return helperError(e, "The reel could not be planned. Try again.");
  }
}
