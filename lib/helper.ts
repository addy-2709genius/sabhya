import "server-only";
import { fail } from "./api";
import { generate, LlmUnavailable, type LlmRequest } from "./llm";
import { adminClient } from "./supabase/server";

/** AI calls outside a run. Each account has a daily limit, because everyone shares one free quota. */
export const HELPER_LIMITS = { read_pdf: 12, suggest: 8, reel_plan: 20 };
export class HelperLimit extends Error {}

export async function askHelper<T>(workspace: string, kind: keyof typeof HELPER_LIMITS, r: Omit<LlmRequest<T>, "hooks">) {
  const db = adminClient();
  let row: string | null = null;
  return generate<T>({
    ...r,
    hooks: {
      beforeCall: async () => {
        const since = new Date(Date.now() - 86_400_000).toISOString();
        const { count, error } = await db.from("helper_calls").select("*", { count: "exact", head: true }).eq("workspace_id", workspace).eq("kind", kind).gte("created_at", since);
        if (error) throw new Error(error.message);
        if ((count ?? 0) >= HELPER_LIMITS[kind]) throw new HelperLimit(`You have used all ${HELPER_LIMITS[kind]} of today's AI requests for this. Try again tomorrow.`);
        const saved = await db.from("helper_calls").insert({ workspace_id: workspace, kind }).select("id").single();
        if (saved.error) throw new Error(saved.error.message);
        row = saved.data.id;
      },
      afterCall: async ({ refund, tokens }) => {
        if (!row) return;
        await (refund ? db.from("helper_calls").delete().eq("id", row) : db.from("helper_calls").update({ tokens }).eq("id", row));
      },
      onWait: async () => {},
    },
  });
}

/** The answer to give the browser when an AI request outside a run did not work. */
export function helperError(e: unknown, otherwise: string) {
  if (e instanceof HelperLimit) return fail(e.message, 429);
  if (e instanceof LlmUnavailable) return fail(e.message.replace(/ Your work is saved\. .*$/, " Try again later."), 503);
  console.error(otherwise, e);
  return fail(otherwise, 500);
}
