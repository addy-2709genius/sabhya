/** Agents from earlier versions. They are gone from the database, but past runs still show their work. */
const PAST: Record<string, string> = {
  "guest-season-researcher": "Guest and Season Researcher", "campaign-strategist": "Campaign Strategist", "content-writer": "Content Writer", "compliance-checker": "Compliance Checker",
};
export function agentName(slug: string | null, agents: { slug: string; name: string }[]) {
  if (!slug) return "Sabhya";
  return agents.find((a) => a.slug === slug)?.name ?? PAST[slug] ?? (slug[0].toUpperCase() + slug.slice(1)).replace(/-/g, " ");
}
