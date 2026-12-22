import { apiBrand, fail } from "@/lib/api";
import { loadFacts } from "@/lib/brand";
import { today } from "@/lib/calendar";
import { askHelper, helperError } from "@/lib/helper";
import { agentFacts } from "@/lib/profile";
import { dateChoices, readSuggestions, SUGGEST_SYSTEM, suggestPrompt, suggestProblem, suggestSchema } from "@/lib/suggest";

export const maxDuration = 300;

/** Three campaign ideas from confirmed facts. Nothing is started or saved. */
export async function POST() {
  const brand = await apiBrand();
  if (!brand) return fail("Log in again.", 401);
  const known = agentFacts(await loadFacts(brand.workspace_id));
  const facts = known.facts.split("\n").filter(Boolean);
  if (!facts.length) return fail("There are no confirmed facts to work from. Open Business and confirm at least one.");
  const now = today();
  const dates = dateChoices(now);
  try {
    const { value } = await askHelper(brand.workspace_id, "suggest", {
      system: SUGGEST_SYSTEM, prompt: suggestPrompt({ name: brand.name, industry: brand.industry_slug, facts }, now, dates), schema: suggestSchema, maxOutput: 900,
      check: (v) => suggestProblem(v, dates, facts),
    });
    return Response.json(readSuggestions(value, dates, facts));
  } catch (e) {
    return helperError(e, "The suggestions could not be made. Try again.");
  }
}
