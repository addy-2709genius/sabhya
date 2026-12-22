import { extractText, getDocumentProxy } from "unpdf";
import { fail } from "@/lib/api";
import { askHelper, HelperLimit } from "@/lib/helper";
import { LlmUnavailable } from "@/lib/llm";
import { findMedia } from "@/lib/media-store";
import { PDF_SYSTEM, pdfParts, pdfPrompt, pdfSchema, provenFacts, type PdfFact } from "@/lib/pdf-facts";
import { adminClient, getUserId, userClient } from "@/lib/supabase/server";

export const maxDuration = 300;

/** Reads a PDF into facts for the owner to confirm. Nothing it finds is used until they do. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const media = (await getUserId()) ? await findMedia((await params).id) : null;
  if (!media || media.kind !== "pdf") return fail("PDF not found", 404);
  const { data, error } = await (await userClient()).storage.from("media").download(media.path);
  if (error) return fail("The PDF could not be opened. Try again.", 502);

  let text: string;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(await data.arrayBuffer()));
    if (pdf.numPages > 60) return fail("This PDF has more than 60 pages. Upload only the pages about prices, services or terms.");
    text = (await extractText(pdf, { mergePages: false })).text.join("\n\n");
  } catch {
    return fail("This PDF could not be read. It may be damaged or locked with a password.");
  }
  if (text.replace(/\s/g, "").length < 40) return fail("This PDF is a picture of text, so there are no words to read. Type the main facts in yourself.");

  const { parts, unread } = pdfParts(text);
  const found: PdfFact[] = [];
  try {
    for (const part of parts)
      found.push(...(await askHelper(media.workspace_id, "read_pdf", { system: PDF_SYSTEM, prompt: pdfPrompt(part), schema: pdfSchema, maxOutput: 1800 })).value.facts);
  } catch (e) {
    if (e instanceof HelperLimit) return fail(e.message, 429);
    if (e instanceof LlmUnavailable) return fail(e.message.replace(/ Your work is saved\. Resume later, when the limit has reset\.| Your work is saved\. Wait a few minutes, then resume.*$/, " Try again later."), 503);
    console.error("PDF reading failed", e);
    return fail("The PDF could not be read. Try again.", 500);
  }
  const facts = provenFacts(found, text).slice(0, 60);
  const db = adminClient();
  // Reading again replaces what was waiting, and keeps what the owner already confirmed.
  const kept = await db.from("brand_facts").select("text").eq("media_id", media.id).not("confirmed_at", "is", null);
  const cleared = await db.from("brand_facts").delete().eq("media_id", media.id).is("confirmed_at", null);
  if (kept.error || cleared.error) return fail("The facts could not be saved. Try again.", 500);
  const fresh = facts.filter((f) => !kept.data.some((k) => k.text === f.text));
  const stamp = Date.now();
  if (fresh.length) {
    const saved = await db.from("brand_facts").insert(fresh.map((f, i) => ({ workspace_id: media.workspace_id, key: `doc:${media.id}:${stamp}:${i}`, section: f.section, text: f.text, source: "document", media_id: media.id, sort: 100 + i })));
    if (saved.error) return fail("The facts could not be saved. Try again.", 500);
  }
  await db.from("media").update({ read_at: new Date().toISOString() }).eq("id", media.id);
  return Response.json({ found: fresh.length, dropped: found.length - facts.length, unread });
}
