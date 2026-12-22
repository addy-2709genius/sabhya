import { z } from "zod";
import { canDecide } from "./can-decide";
import { isTime, toInstant } from "./calendar";
import { isDate } from "./dates";
import { ruleIssues } from "./engine/claims";
import { goalIssues } from "./engine/goal";
import type { Body, Brand, Format, Issue } from "./engine/types";

/** What the owner can do to one draft. Every change is checked here, whoever calls it. */

const line = (max: number, what: string) => z.string().trim().max(max, `Keep the ${what} under ${max.toLocaleString("en-IN")} characters.`);
export const editSchema = z.object({
  title: line(120, "title").min(1, "Give the draft a title."),
  hook: line(300, "first line").min(1, "Write a first line."),
  caption: line(2000, "caption").min(1, "Write a caption."),
  hashtags: z.array(line(60, "hashtag").min(1)).max(30, "Instagram allows 30 hashtags."),
  image_idea: line(600, "photo idea"),
  slides: z.array(line(300, "slide")).max(10, "Use 10 slides or fewer.").optional(),
  local_caption: line(2000, "local caption").optional(),
  scenes: z
    .array(z.object({ seconds: z.number("Give each scene a length in seconds.").min(1, "Each scene needs at least 1 second.").max(90, "Keep each scene under 90 seconds."), shot: line(500, "shot"), voice: line(500, "voice line"), on_screen: line(300, "on-screen text") }))
    .max(12, "Use 12 scenes or fewer."),
});

const version = z.number().int().positive();
export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), version, body: editSchema }),
  z.object({ action: z.literal("restore"), version, from: version }),
  z.object({ action: z.literal("approve"), version }),
  z.object({ action: z.literal("reject"), version, note: line(500, "reason").default("") }),
  z.object({ action: z.literal("schedule"), date: z.string().refine(isDate, "Choose a day."), time: z.string().refine(isTime, "Choose a time.") }),
  z.object({ action: z.literal("unschedule") }),
  /** Only a note for the owner. Sabhya never posts anything. */
  z.object({ action: z.literal("posted"), done: z.boolean() }),
]);
export type ItemAction = z.infer<typeof actionSchema>;

export type ItemState = {
  id: string; workspace_id: string; format: Format; status: string; current_version: number; posted_at: string | null;
  run: { status: string; pause_reason: string | null; facts: string; blocked: string[]; goal: string; direction: string | null; brand_snapshot: Pick<Brand, "name" | "location"> };
};

export interface ItemStore {
  load(id: string): Promise<ItemState>;
  versions(id: string): Promise<{ version: number; body: Body }[]>;
  addVersion(item: ItemState, version: number, body: Body): Promise<void>;
  removeVersion(id: string, version: number): Promise<void>;
  /** Changes the item only if it is still at `expected`. Returns false when it is not. */
  update(id: string, expected: number, patch: { current_version?: number; body?: Body; check_result?: { issues: Issue[] }; status: string }): Promise<boolean>;
  addDecision(item: ItemState, version: number, decision: "approved" | "rejected", note: string | null, userId: string): Promise<void>;
  schedule(item: ItemState, at: string): Promise<void>;
  unschedule(id: string): Promise<void>;
  setPosted(id: string, at: string | null): Promise<void>;
}

const STALE = "This draft changed in another tab. Reload the page and try again.";

/** Returns a message for the owner when the change was refused, or null when it was saved. */
export async function applyAction(id: string, a: ItemAction, userId: string, store: ItemStore): Promise<string | null> {
  const item = await store.load(id);
  if (!canDecide(item.run)) return "The agents have not finished with this draft. You can change it when the run ends.";
  if (item.posted_at && a.action !== "posted") return "You marked this as posted. Undo that before you change it.";
  if ("version" in a && a.version !== item.current_version) return STALE;

  switch (a.action) {
    case "edit":
    case "restore": {
      const versions = await store.versions(id);
      const old = a.action === "restore" ? versions.find((v) => v.version === a.from)?.body : null;
      if (a.action === "restore" && !old) return "That version was not found.";
      const next: Body = a.action === "edit" ? a.body : old!;
      if (item.format === "reel_script" && !next.scenes.length) return "A reel needs at least one scene.";
      const body = { ...next, scenes: item.format === "reel_script" ? next.scenes : [], ...(next.slides && { slides: item.format === "carousel" ? next.slides : [] }) };
      const number = Math.max(item.current_version, ...versions.map((v) => v.version)) + 1;
      await store.addVersion(item, number, body);
      const issues = [...goalIssues(body, item.run), ...ruleIssues(body, item.run.facts, item.run.blocked)];
      const saved = await store.update(id, item.current_version, {
        current_version: number, body, check_result: { issues }, status: issues.length ? "needs_changes" : "draft",
      });
      if (saved) return null;
      await store.removeVersion(id, number);
      return STALE;
    }
    case "approve":
    case "reject": {
      const decision = a.action === "approve" ? "approved" : "rejected";
      if (item.status === decision) return null;
      if (!(await store.update(id, item.current_version, { status: decision }))) return STALE;
      await store.addDecision(item, item.current_version, decision, a.action === "reject" ? a.note || null : null, userId);
      if (decision === "rejected") await store.unschedule(id);
      return null;
    }
    case "schedule":
      if (item.status === "rejected") return "You rejected this draft. Approve it before you give it a time.";
      await store.schedule(item, toInstant(a.date, a.time));
      return null;
    case "unschedule":
      await store.unschedule(id);
      return null;
    case "posted":
      if (a.done && item.status !== "approved") return "Approve this draft before you mark it as posted.";
      if (a.done !== Boolean(item.posted_at)) await store.setPosted(id, a.done ? new Date().toISOString() : null);
      return null;
  }
}
