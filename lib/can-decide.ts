/** Agents may still rewrite a draft until its run can go no further. */
export function canDecide(run: { status: string; pause_reason: string | null }) {
  return run.status === "completed" || (run.status === "paused" && (run.pause_reason === "call_limit" || run.pause_reason === "token_limit"));
}
