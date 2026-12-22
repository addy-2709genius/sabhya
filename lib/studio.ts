import "server-only";
import { loadFacts } from "./brand";
import { designSchema, type Design, type PriceRow } from "./design";
import { ruleIssues } from "./engine/claims";
import type { Body, Brand, Format } from "./engine/types";
import { firstDesign } from "./first-design";
import { supabaseItemStore } from "./item-store";
import type { Media } from "./media";
import { listMedia } from "./media-store";
import { priceRows, readProfile } from "./profile";
import { firstReel, reelSchema, type Reel } from "./reel";
import { canSeeItem } from "./runs";
import { adminClient, userClient } from "./supabase/server";

/** Everything the image and reel editors need for one draft. */
export type Studio = {
  id: string; run_id: string; format: Format; status: string; version: number; position: number; body: Body; media: Media[]; chosen: string[]; rows: PriceRow[];
  brand: { name: string; logo: string | null; colours: Design["colours"]; contact: string }; design: Design; reel: Reel | null; saved: boolean;
};

/** Reads as the signed-in user, so another company's draft is never found. */
export async function loadStudio(id: string): Promise<Studio | null> {
  if (!(await canSeeItem(id))) return null;
  const db = await userClient();
  const { data, error } = await db.from("content_items").select("id, run_id, workspace_id, format, status, current_version, position, body, design, runs(media_ids, brand_snapshot, content_items(position, design))").eq("id", id).single();
  if (error) throw new Error(error.message);
  const run = data.runs as unknown as { media_ids: string[]; brand_snapshot: Brand; content_items: { position: number; design: unknown }[] };
  const [brand, media, facts] = await Promise.all([db.from("brands").select("name, profile").eq("workspace_id", data.workspace_id).single(), listMedia(data.workspace_id), loadFacts(data.workspace_id)]);
  if (brand.error) throw new Error(brand.error.message);
  const profile = readProfile(brand.data.profile);
  const images = media.filter((m) => m.kind === "image");
  const picked = images.filter((m) => run.media_ids.includes(m.id));
  const contact = facts.find((f) => f.key === "contact" && f.confirmed_at)?.text.replace("How to book or ask: ", "") ?? "";
  const rows = priceRows(facts);
  const saved = data.design as { image?: unknown; reel?: unknown } | null;
  const image = designSchema.safeParse(saved?.image);
  const reel = reelSchema.safeParse(saved?.reel);
  const item = { format: data.format as Format, position: data.position as number, body: data.body as Body };
  const used = run.content_items.filter((i) => i.position !== data.position).flatMap((i) => ((i.design as { image?: Design } | null)?.image?.photos ?? []));
  return {
    id, run_id: data.run_id, status: data.status, version: data.current_version, ...item, media: images, chosen: picked.map((m) => m.id), rows,
    brand: { name: brand.data.name, logo: images.some((m) => m.id === profile.logo) ? profile.logo : null, colours: profile.colours, contact },
    design: image.success ? image.data : firstDesign(item, { photos: picked.length ? picked : images, used, rows, contact, colours: profile.colours }),
    reel: item.format !== "reel_script" ? null : reel.success ? reel.data : firstReel(item.body, picked.length > 3 ? picked : images, contact, profile.colours), saved: image.success,
  };
}

/** Saves an image design or a reel next to the other one. Returns warnings about its words, or a refusal. */
export async function saveDesign(id: string, part: { image: Design } | { reel: Reel }): Promise<{ refused: string } | { warnings: string[] }> {
  if (!(await canSeeItem(id))) return { refused: "Draft not found" };
  const mine = await userClient();
  const item = await mine.from("content_items").select("workspace_id, design").eq("id", id).single();
  if (item.error) return { refused: "Draft not found" };
  const ws = item.data.workspace_id;
  const photos = [...new Set("image" in part ? part.image.photos : part.reel.scenes.map((s) => s.photo))];
  const [own, known, state] = await Promise.all([
    photos.length ? mine.from("media").select("id").eq("workspace_id", ws).eq("kind", "image").in("id", photos) : { data: [], error: null },
    loadFacts(ws), supabaseItemStore(adminClient()).load(id),
  ]);
  if (own.error || own.data.length !== photos.length) return { refused: "One of the photos is no longer in Media Corner. Choose another." };
  const { error } = await adminClient().from("content_items").update({ design: { ...(item.data.design as object | null), ...part } }).eq("id", id);
  if (error) return { refused: "Your design could not be saved. Try again." };
  const text = "image" in part ? [part.image.headline, part.image.line, part.image.cta, ...part.image.slides] : part.reel.scenes.map((s) => s.text).concat(part.reel.cta);
  const facts = [state.run.facts, ...known.filter((f) => f.confirmed_at).map((f) => f.text)].join("\n");
  const body: Body = { title: "", hook: text.join("\n"), caption: "", hashtags: [], image_idea: "", scenes: [] };
  return { warnings: ruleIssues(body, facts, state.run.blocked).map((i) => `“${i.quote}”: ${i.problem}`) };
}
