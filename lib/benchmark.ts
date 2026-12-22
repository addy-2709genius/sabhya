/**
 * Every benchmark run must use one model from start to finish. Start it with LLM_FIXED_MODEL set,
 * then check the saved steps with this. A run that lists any problem must not be scored.
 */
export function oneModel(steps: { step_key: string; model: string | null; status: string }[], model: string): string[] {
  const done = steps.filter((s) => s.status === "done");
  if (!done.length) return ["no finished steps"];
  return done.filter((s) => s.model !== model).map((s) => `${s.step_key} used ${s.model ?? "an unknown model"}`);
}
