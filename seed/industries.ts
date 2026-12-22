export type IndustrySeed = {
  slug: string;
  name: string;
  is_ready: boolean;
  rules: string[];
  blocked_phrases: string[];
};

export const industries: IndustrySeed[] = [
  {
    slug: "hospitality",
    name: "Hospitality",
    is_ready: true,
    rules: [
      "Prices, discounts, inclusions and free extras must appear in the business facts, with their conditions.",
      "Do not claim rooms are running out or an offer is ending unless the facts say so.",
      "Star ratings, awards, licences and 'verified' or 'certified' claims need a supporting fact.",
      "Do not promise weather, views, wildlife sightings, quiet or travel times unless the facts support them.",
      "Never write or imply a guest review, quote or story that was not supplied.",
      "Safety, hygiene and accessibility statements must match the facts exactly.",
      "Do not use religious or festival wording that mocks, ranks or excludes a community.",
    ],
    // Matched without regard to case. A match is always flagged, whatever the AI checker says.
    blocked_phrases: [
      "guaranteed",
      "100% safe",
      "completely safe",
      "best homestay",
      "best hotel",
      "number one",
      "no. 1",
      "#1",
      "cheapest",
      "lowest price",
      "last few rooms",
      "only a few rooms left",
      "selling out fast",
      "our guests say",
      "5-star",
      "five-star",
    ],
  },
  { slug: "fintech", name: "Fintech", is_ready: false, rules: [], blocked_phrases: [] },
  { slug: "retail", name: "Retail", is_ready: false, rules: [], blocked_phrases: [] },
];
