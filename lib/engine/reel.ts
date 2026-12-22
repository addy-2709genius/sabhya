import type { Body } from "./types";

export const REEL = { minSeconds: 15, maxSeconds: 30, minScenes: 4, minCaptionWords: 40 };
export const REEL_RULE = `Every reel_script needs ${REEL.minScenes} to 7 scenes, ${REEL.minSeconds} to ${REEL.maxSeconds} seconds in total, and its own full caption of 40 to 120 words with a first line, hashtags and a cover photo idea.`;
const WORDS_PER_SECOND = 2.5;

type Scene = Body["scenes"][number];
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const needs = (s: Scene) => Math.max(2, Math.ceil(words(s.voice) / WORDS_PER_SECOND));
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

/** Says what is wrong with a reel that must be written again, or null. */
export function reelProblem(b: Body): string | null {
  if (b.scenes.length < REEL.minScenes) return `returned a reel with fewer than ${REEL.minScenes} scenes`;
  if (sum(b.scenes.map(needs)) > REEL.maxSeconds) return `returned a reel that cannot be spoken in ${REEL.maxSeconds} seconds`;
  if (words(b.caption) < REEL.minCaptionWords) return "returned a reel without a full caption";
  return null;
}

/** Sets scene lengths so the total is inside the limits and every voice line fits. */
export function fitScenes(scenes: Scene[]): Scene[] {
  if (!scenes.length) return scenes;
  const least = scenes.map(needs);
  const t = scenes.map((s, i) => Math.max(Math.round(s.seconds) || 0, least[i]));
  while (sum(t) < REEL.minSeconds) t[t.indexOf(Math.min(...t))]++;
  while (sum(t) > REEL.maxSeconds) {
    const spare = t.map((n, i) => n - least[i]);
    const most = Math.max(...spare);
    if (most <= 0) break;
    t[spare.indexOf(most)]--;
  }
  return scenes.map((s, i) => ({ ...s, seconds: t[i] }));
}
