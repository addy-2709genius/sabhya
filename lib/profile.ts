import { z } from "zod";

/** What an owner can tell Sabhya, and how it becomes facts. No database or AI here. */

const text = (max: number, what: string) => z.string().trim().max(max, `Keep ${what} under ${max.toLocaleString("en-IN")} characters.`);
const colour = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour.");
const priced = z.object({ name: text(80, "each name"), price: text(40, "each price"), unit: text(40, "each unit"), note: text(200, "each note") });
export type Priced = z.infer<typeof priced>;

export const profileSchema = z.object({
  location: text(160, "the location"),
  about: text(1500, "the description"),
  answers: z.record(z.string().max(40), text(300, "each answer")),
  logo: z.uuid().nullable(),
  colours: z.object({ main: colour, second: colour }),
  offerings: z.array(priced).max(30, "Add up to 30. Combine similar ones."),
  menu: z.array(priced).max(60, "Add up to 60 dishes."),
  terms: text(1500, "the terms"),
  voice: text(400, "the tone of voice"),
  contact: text(300, "the contact details"),
});
export type Profile = z.infer<typeof profileSchema>;
export const DEFAULT_COLOURS = { main: "#1d4a37", second: "#f1e9d8" };
const EMPTY: Profile = { location: "", about: "", answers: {}, logo: null, colours: DEFAULT_COLOURS, offerings: [], menu: [], terms: "", voice: "", contact: "" };
/** Fills the gaps in a saved profile, so older ones still open. */
export const readProfile = (saved: unknown): Profile => ({ ...EMPTY, ...(saved as Partial<Profile>) });

type Ask = { key: string; label: string; short: string; example: string };
type Trade = { offering: string; offerings: string; unit: string; offerExample: string; menu?: string; asks: Ask[]; terms: string; contact: string; voice: string };
const ask = (key: string, short: string, label: string, example: string): Ask => ({ key, short, label, example });

export const TRADES: Record<string, Trade> = {
  hospitality: {
    offering: "Room", offerings: "Rooms", unit: "a night", offerExample: "Valley room", menu: "Meals",
    asks: [
      ask("capacity", "Rooms and guests", "How many rooms are there, and how many guests can stay?", "4 rooms, up to 10 guests"),
      ask("included", "Included in the stay", "What is included in the price?", "Breakfast, Wi-Fi and parking for two cars"),
      ask("times", "Check-in and check-out", "What are your check-in and check-out times?", "Check-in from 1 pm, check-out by 11 am"),
      ask("nearby", "Nearby", "What is close by, and how far?", "Bus stand 3 km, forest trail 400 m"),
      ask("rules", "House rules", "Do you have rules on pets, smoking or visitors?", "Pets welcome. No smoking indoors"),
    ],
    terms: "50% advance to confirm.\nFree cancellation up to 7 days before check-in.", contact: "WhatsApp message to the number on our profile", voice: "Warm and plain. We sound like the family who runs the place.",
  },
  restaurant: {
    offering: "Offer or service", offerings: "Offers and services", unit: "per person", offerExample: "Weekday lunch thali", menu: "Menu",
    asks: [
      ask("cuisine", "Food", "What kind of food do you serve?", "Home-style Tamil food"),
      ask("diet", "Diet", "Is it vegetarian, non-vegetarian, or both? Any Jain or vegan dishes?", "Pure vegetarian, with Jain dishes on request"),
      ask("hours", "Open", "When are you open?", "8 am to 10 pm, closed on Monday"),
      ask("seats", "Seating", "How many people can sit, and can they book a table?", "40 seats. Tables of 6 or more can be booked"),
      ask("delivery", "Delivery", "Do you deliver or allow takeaway?", "Takeaway, and delivery within 4 km"),
    ],
    terms: "Table is held for 15 minutes.", contact: "Call or walk in", voice: "Friendly and hungry. Short sentences.",
  },
  retail: {
    offering: "Product", offerings: "Products", unit: "each", offerExample: "Handloom cotton saree",
    asks: [
      ask("range", "What we sell", "What do you sell, and for whom?", "Cotton clothing for women and children"),
      ask("hours", "Open", "When is the shop open?", "10 am to 9 pm every day"),
      ask("delivery", "Delivery", "Do you deliver, and where?", "Across India in 4 to 6 days"),
      ask("source", "Where it comes from", "Who makes your products?", "Woven by 12 families in Chanderi"),
    ],
    terms: "Exchange within 7 days with the bill. No cash refunds.", contact: "Visit the shop or message us on WhatsApp", voice: "Helpful and honest, like someone behind the counter.",
  },
  clinic: {
    offering: "Service", offerings: "Services", unit: "per visit", offerExample: "Dental check-up",
    asks: [
      ask("doctors", "Doctors", "Who are the doctors, and what are their qualifications?", "Dr Meera Nair, BDS, MDS"),
      ask("hours", "Visiting hours", "What are your visiting hours?", "Monday to Saturday, 10 am to 2 pm and 5 pm to 8 pm"),
      ask("visit", "The first visit", "What happens in a first visit, and what should people bring?", "A 20 minute check. Bring old reports"),
      ask("registration", "Registration", "What is your clinic or doctor registration number?", "Leave blank if you do not want it used"),
    ],
    terms: "Please call if you will be more than 15 minutes late.", contact: "Call the front desk to book", voice: "Calm and clear. Never frightening.",
  },
  education: {
    offering: "Course", offerings: "Courses", unit: "per term", offerExample: "Class 10 Maths, weekday batch",
    asks: [
      ask("learners", "Who it is for", "Who do you teach?", "Classes 8 to 12, CBSE and ICSE"),
      ask("batches", "Batches", "When do batches run, and how big are they?", "Weekdays 4 pm to 6 pm, 15 students at most"),
      ask("teachers", "Teachers", "Who teaches, and what is their experience?", "Two teachers with 12 years of classroom experience"),
      ask("trial", "Trial class", "Can people try a class first?", "One free trial class"),
    ],
    terms: "Fees are paid monthly. No refund after the first two weeks.", contact: "Call or visit between 3 pm and 7 pm", voice: "Encouraging and patient. No pressure.",
  },
  property: {
    offering: "Property", offerings: "Properties", unit: "total price", offerExample: "2 BHK in Baner, 860 sq ft carpet area",
    asks: [
      ask("areas", "Areas covered", "Which areas do you work in?", "Baner, Balewadi and Aundh in Pune"),
      ask("registration", "RERA", "What is your RERA registration number?", "Add it exactly as printed"),
      ask("status", "Status", "Are the homes ready, or when is possession?", "Ready to move in"),
      ask("visits", "Site visits", "When can people visit?", "Any day from 10 am to 6 pm, by appointment"),
    ],
    terms: "Brokerage is one month's rent plus GST.", contact: "Call to arrange a visit", voice: "Straightforward. Say what is there and what is not.",
  },
  agency: {
    offering: "Service", offerings: "Services", unit: "per month", offerExample: "Social media management, 12 posts",
    asks: [
      ask("clients", "Who we work with", "Which kinds of clients do you work with?", "Restaurants and hotels in Goa"),
      ask("process", "How we work", "How does a project run, from first call to finish?", "Call, plan in 5 days, weekly review"),
      ask("team", "Team", "Who is on the team?", "Six people: two designers, two writers, two managers"),
      ask("proof", "Work we may show", "Which results or client names may you share, with permission?", "Leave blank if you have no written permission"),
    ],
    terms: "Three-month minimum. Two rounds of changes are included.", contact: "Email us to arrange a call", voice: "Direct and practical. No jargon.",
  },
  other: {
    offering: "Service or product", offerings: "Services and products", unit: "each", offerExample: "Your most popular one",
    asks: [
      ask("customers", "Customers", "Who are your customers?", "Families in Indiranagar"),
      ask("hours", "Open", "When are you open?", "9 am to 7 pm, closed on Sunday"),
      ask("different", "What we do our way", "What do you do differently from others nearby?", "We collect and return within a day"),
      ask("area", "Area", "Which area do you serve?", "Within 10 km of the shop"),
    ],
    terms: "Payment on delivery.", contact: "WhatsApp message to the number on our profile", voice: "Plain and friendly.",
  },
};
export const tradeOf = (industry: string) => TRADES[industry] ?? TRADES.other;

export type StepKey = "details" | "look" | "photos" | "offerings" | "menu" | "terms" | "voice" | "contact" | "review";
/** The onboarding steps for one industry, in order. */
export function stepsFor(industry: string): { key: StepKey; title: string; why: string }[] {
  const t = tradeOf(industry);
  return [
    { key: "details", title: "Company details", why: "The basics that every post draws on." },
    { key: "look", title: "Logo and colours", why: "Used in every image and reel." },
    { key: "photos", title: "Photos", why: "Real photos do more than any words. Add a few good ones." },
    { key: "offerings", title: `${t.offerings} and prices`, why: "Agents mention a price only if you give it here." },
    ...(t.menu ? [{ key: "menu" as const, title: t.menu, why: "Dishes and prices for posts and price lists." }] : []),
    { key: "terms", title: "Terms and conditions", why: "Payment, cancellation and other rules. One on each line." },
    { key: "voice", title: "Tone of voice", why: "How you talk to customers, in your own words." },
    { key: "contact", title: "Contact and booking", why: "What people should do when they are interested." },
    { key: "review", title: "Confirm your facts", why: "Agents use a fact only after you confirm it here." },
  ];
}

export type Fact = { key: string; section: StepKey; text: string };
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "item";

/** “3500” becomes “₹3,500”. Anything else is kept as it was typed. */
export function money(price: string) {
  const n = price.replace(/[₹,\s]|rs\.?/gi, "");
  return /^\d+(\.\d{1,2})?$/.test(n) ? `₹${Number(n).toLocaleString("en-IN")}` : price.trim();
}
const pricedText = (p: Priced) => {
  const cost = p.price.trim() && `${money(p.price)}${p.unit.trim() ? ` ${p.unit.trim()}` : ""}`;
  return `${p.name.trim()}${cost ? `: ${cost}` : ""}${p.note.trim() ? `. ${p.note.trim()}` : ""}`;
};

/** Every statement the owner typed. A change to the words makes a new statement, which must be confirmed again. */
export function factsFrom(p: Profile, industry: string): Fact[] {
  const out: Fact[] = [];
  const add = (key: string, section: StepKey, t: string) => {
    if (!t.trim()) return;
    let k = key;
    for (let n = 2; out.some((f) => f.key === k); n++) k = `${key}-${n}`;
    out.push({ key: k, section, text: t.trim() });
  };
  add("about", "details", p.about);
  if (p.location.trim()) add("location", "details", `Location: ${p.location.trim()}`);
  for (const a of tradeOf(industry).asks) if (p.answers[a.key]?.trim()) add(`answer:${a.key}`, "details", `${a.short}: ${p.answers[a.key].trim()}`);
  for (const o of p.offerings) if (o.name.trim()) add(`offering:${slug(o.name)}`, "offerings", pricedText(o));
  for (const m of p.menu) if (m.name.trim()) add(`menu:${slug(m.name)}`, "menu", pricedText(m));
  p.terms.split("\n").forEach((t) => t.trim() && add(`term:${slug(t)}`, "terms", t));
  if (p.contact.trim()) add("contact", "contact", `How to book or ask: ${p.contact.trim()}`);
  return out;
}

export type SavedFact = Omit<Fact, "section"> & { section: string; confirmed_at: string | null };
/** The most text that still fits in one request to the backup AI, next to everything else an agent needs. */
export const FACTS_LIMIT = 2200;
const RANK = ["about", "details", "offerings", "terms", "menu"];

/** What the agents are given: confirmed facts only, most useful sections first. `left` did not fit. */
export function agentFacts(all: SavedFact[]) {
  const ok = all.filter((f) => f.confirmed_at);
  const strip = (key: string, label: string) => ok.find((f) => f.key === key)?.text.replace(label, "") ?? "";
  const rest = ok.filter((f) => f.key !== "location" && f.key !== "contact")
    .map((f, i) => ({ f, i })).sort((a, b) => (RANK.indexOf(a.f.section) + 1 || 9) - (RANK.indexOf(b.f.section) + 1 || 9) || a.i - b.i).map((x) => x.f);
  const used: string[] = [];
  const left: string[] = [];
  let size = 0;
  for (const f of rest) {
    if (size + f.text.length + 1 > FACTS_LIMIT) left.push(f.text);
    else {
      used.push(f.text);
      size += f.text.length + 1;
    }
  }
  return { facts: used.join("\n"), location: strip("location", "Location: "), contact: strip("contact", "How to book or ask: "), left };
}

/** Rows for a price list, taken from confirmed facts so an old price can never be printed. */
export function priceRows(all: Pick<SavedFact, "text" | "section" | "confirmed_at">[]) {
  const seen = new Set<string>();
  return all.filter((f) => f.confirmed_at && ["offerings", "menu"].includes(f.section)).flatMap((f) => {
    const m = f.text.match(/^(.{1,80}?):\s*((?:₹|Rs\.?\s?)\s?[\d,]+(?:\.\d+)?)\s*([^.,;\n]*)/i);
    // The same room may be typed in and also found in a PDF. The first one listed is used.
    const name = m && slug(m[1]);
    if (!name || seen.has(name)) return [];
    seen.add(name);
    return m ? [{ name: m[1].trim(), price: money(m[2]), unit: m[3].trim(), section: f.section }] : [];
  });
}

/** Which steps have something in them. */
export function doneSteps(p: Profile, industry: string, has: { photos: number; facts: SavedFact[] }): Record<StepKey, boolean> {
  return {
    details: Boolean(p.about.trim() && p.location.trim()),
    look: Boolean(p.logo),
    photos: has.photos >= 4,
    offerings: p.offerings.some((o) => o.name.trim()),
    menu: p.menu.some((m) => m.name.trim()),
    terms: Boolean(p.terms.trim()),
    voice: Boolean(p.voice.trim()),
    contact: Boolean(p.contact.trim()),
    review: has.facts.length > 0 && has.facts.every((f) => f.confirmed_at),
  };
}
export function percentDone(industry: string, done: Record<StepKey, boolean>) {
  const steps = stepsFor(industry);
  return Math.round((100 * steps.filter((s) => done[s.key]).length) / steps.length);
}
