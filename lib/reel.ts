import { z } from "zod";

/** A reel made from the owner's own photos. Code makes the video, so editing a scene needs no AI. */
export const REEL_LIMITS = { minScenes: 4, maxScenes: 8, minSeconds: 15, maxSeconds: 30, text: 60 };
const colour = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour.");
export const MOVES = { in: "Slowly closer", out: "Slowly back", left: "Drift left", right: "Drift right" } as const;
export type Move = keyof typeof MOVES;
export const reelSchema = z.object({
  scenes: z.array(z.object({
    photo: z.uuid(), text: z.string().trim().max(REEL_LIMITS.text, `Keep each scene's text under ${REEL_LIMITS.text} characters.`),
    seconds: z.number().min(2, "Each scene needs at least 2 seconds.").max(8, "Keep each scene to 8 seconds or less."), move: z.enum(Object.keys(MOVES) as [Move, ...Move[]]),
  })).min(REEL_LIMITS.minScenes, "Use at least 4 photos.").max(REEL_LIMITS.maxScenes, "Use 8 photos or fewer."),
  cta: z.string().trim().max(60, "Keep the call to action under 60 characters."),
  colours: z.object({ main: colour, second: colour }),
});
export type Reel = z.infer<typeof reelSchema>;
