import { z } from "zod";
import { isDate } from "@/lib/dates";
import { formatAnswers } from "@/lib/engine/owner";
import { REDO_CALLS } from "@/lib/engine/select";
import { canSeeRun, loadSnapshot } from "@/lib/runs";
import { adminClient } from "@/lib/supabase/server";

const text = z.string().trim().min(1, "Write something first.").max(500, "Keep it under 500 characters.");
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("answer"), answers: z.record(z.string().max(250), z.string().trim().max(300, "Keep each answer under 300 characters.")) }),
  z.object({ action: z.literal("comment"), text }),
  z.object({ action: z.literal("redirect"), text }),
]);

const fail = (error: string, status = 409) => Response.json({ error }, { status });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await canSeeRun(id))) return fail("Run not found", 404);
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "That did not work.", 400);
  const a = parsed.data;
  const db = adminClient();

  if (a.action === "pause") {
    const { error } = await db.from("runs")
      .update({ status: "paused", pause_reason: "owner", pause_message: "You paused this run. A step that had already started will still finish and be saved." })
      .eq("id", id).eq("status", "running");
    if (error) return fail("Could not pause the run. Try again.", 500);
  }

  if (a.action === "answer") {
    const snapshot = await loadSnapshot(id);
    if (!snapshot) return fail("Run not found", 404);
    if (snapshot.questions.length) {
      const bad = snapshot.questions.find((q) => a.answers[q.text] && ((q.kind === "date" && !isDate(a.answers[q.text])) || (q.kind === "yesno" && !/^(yes|no)$/i.test(a.answers[q.text]))));
      if (bad) return fail(`Check your answer to: ${bad.text}`, 400);
      const saved = await db.from("messages").insert({ workspace_id: snapshot.run.workspace_id, run_id: id, author: "owner", kind: "note", body: formatAnswers(snapshot.questions, a.answers) });
      if (saved.error) return fail("Could not save your answers. Try again.", 500);
    }
  }

  if (a.action === "resume" || a.action === "answer") {
    const { error } = await db.from("runs")
      .update({ status: "running", pause_reason: null, pause_message: null })
      .eq("id", id).eq("status", "paused").not("pause_reason", "in", "(call_limit,token_limit)");
    if (error) return fail("Could not resume the run. Try again.", 500);
  }

  if (a.action === "comment") {
    const { data: run, error } = await db.from("runs").select("workspace_id, status").eq("id", id).single();
    if (error) return fail("Could not save your comment. Try again.", 500);
    if (run.status === "completed") return fail("This run is finished, so no agent would see a comment.");
    const saved = await db.from("messages").insert({ workspace_id: run.workspace_id, run_id: id, author: "owner", kind: "comment", body: a.text });
    if (saved.error) return fail("Could not save your comment. Try again.", 500);
  }

  if (a.action === "redirect") {
    const { data: run, error: missing } = await db.from("runs").select("mode, calls_used, call_limit").eq("id", id).single();
    if (missing) return fail("Could not redirect the run. Try again.", 500);
    const need = REDO_CALLS[run.mode as keyof typeof REDO_CALLS];
    if (run.call_limit - run.calls_used < need) return fail(`A new direction can need ${need} AI calls, and this run does not have them left. Start a new run instead.`);
    const { data, error } = await db.rpc("redirect_run", { p_run: id, p_direction: a.text });
    if (error) return fail("Could not redirect the run. Try again.", 500);
    if (!data) return fail("This run can no longer change direction. Start a new run instead.");
  }
  return Response.json({ ok: true });
}
