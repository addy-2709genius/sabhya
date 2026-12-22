export type IndustrySeed = {
  slug: string;
  name: string;
  is_ready: boolean;
  rules: string[];
  blocked_phrases: string[];
};

/** Claims that need proof in any trade. */
const COMMON = ["guaranteed", "number one", "no. 1", "#1", "cheapest", "lowest price", "selling out fast", "our customers say", "100% safe"];

export const industries: IndustrySeed[] = [
  {
    slug: "hospitality",
    name: "Hotel or homestay",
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
  {
    slug: "restaurant", name: "Restaurant or café", is_ready: true,
    rules: [
      "Prices, offers and portion sizes must appear in the business facts, with their conditions.",
      "Vegetarian, vegan, Jain, halal, gluten-free and allergy statements must match the facts exactly.",
      "Do not make health or weight-loss claims about food.",
      "Do not say a dish or table is running out unless the facts say so.",
      "Never write or imply a guest review, award or rating that was not supplied.",
    ],
    blocked_phrases: [...COMMON, "best restaurant", "best food", "100% hygienic", "cures", "boosts immunity", "allergy-free"],
  },
  {
    slug: "retail", name: "Shop", is_ready: true,
    rules: [
      "Prices, discounts, stock and delivery times must appear in the business facts, with their conditions.",
      "Do not compare with another shop or brand unless the facts support it.",
      "Material, origin, handmade, organic and warranty claims must match the facts exactly.",
      "Do not say stock is running out unless the facts say so.",
      "Never write or imply a customer review that was not supplied.",
    ],
    blocked_phrases: [...COMMON, "best price", "100% original", "100% pure", "original price", "last piece", "chemical-free"],
  },
  {
    slug: "clinic", name: "Clinic", is_ready: true,
    rules: [
      "Never promise a cure, a result, painless treatment or no side effects.",
      "Do not diagnose, advise a treatment or tell anyone to stop or start a medicine.",
      "Qualifications, registrations, services and fees must match the facts exactly.",
      "Never use a patient's story, photo or before-and-after result.",
      "Do not frighten people into booking. Say that urgent problems need emergency care.",
    ],
    blocked_phrases: [...COMMON, "cure", "permanent cure", "painless", "no side effects", "100% success", "best doctor", "miracle", "before and after"],
  },
  {
    slug: "education", name: "Education or coaching", is_ready: true,
    rules: [
      "Never promise marks, ranks, admission, a job or a salary.",
      "Results, pass rates and student numbers need a supporting fact with its year.",
      "Do not name or show a student, or use their marks, unless the facts say permission was given.",
      "Fees, duration, batch dates and recognition must match the facts exactly.",
      "Do not shame students or parents, or frighten them about failure.",
    ],
    blocked_phrases: [...COMMON, "guaranteed admission", "guaranteed job", "100% placement", "100% result", "assured rank", "best coaching", "sure shot"],
  },
  {
    slug: "property", name: "Property", is_ready: true,
    rules: [
      "Price, area, location, status and possession date must match the facts exactly.",
      "Never promise appreciation, rental income or returns.",
      "Name a RERA registration only if its number is in the facts. Do not imply approval that is not there.",
      "Travel times and nearby places need a supporting fact.",
      "Do not state or imply a preference about a buyer's or tenant's religion, caste, diet, gender or marital status.",
    ],
    blocked_phrases: [...COMMON, "assured returns", "guaranteed returns", "sure appreciation", "best investment", "risk-free", "last few units", "bachelors not allowed", "loan guaranteed"],
  },
  {
    slug: "agency", name: "Agency", is_ready: true,
    rules: [
      "Never promise followers, leads, rankings, sales or viral posts.",
      "Name a client or show a result only if the facts say the client agreed.",
      "Figures need a supporting fact with what was measured and when.",
      "Services, prices and turnaround times must match the facts exactly.",
      "Do not claim a partnership or certification that is not in the facts.",
    ],
    blocked_phrases: [...COMMON, "guaranteed results", "go viral", "10x", "rank first", "guaranteed leads", "best agency"],
  },
  {
    slug: "other", name: "Something else", is_ready: true,
    rules: [
      "Prices, offers and conditions must appear in the business facts.",
      "Awards, licences, ratings and certificates need a supporting fact.",
      "Do not promise a result the facts do not support.",
      "Never write or imply a customer review that was not supplied.",
    ],
    blocked_phrases: COMMON,
  },
  { slug: "fintech", name: "Fintech", is_ready: false, rules: [], blocked_phrases: [] },
];
