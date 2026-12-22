/** The same made-up business, goals, dates and answers for every version of the team. Do not change these between runs. */
/** BENCH_MODEL picks another model when this one is at its daily limit. Never compare runs from two models. */
export const MODEL = process.env.BENCH_MODEL || "gemini-3.5-flash-lite";
/** The day every run believes it is, so dates and questions are the same whenever it is run. */
export const TODAY = "2026-12-23";

export const FACTS = [
  "Three rooms, each with its own bathroom.",
  "The Garden Room costs ₹3,200 a night for two people, breakfast included.",
  "The Attic Room costs ₹4,100 a night for two people, breakfast included.",
  "Breakfast is home-cooked and served from 8 to 10 in the morning.",
  "Dinner is ₹350 a person and must be ordered by 4 pm.",
  "Check-in is from 1 pm and check-out is by 11 am.",
  "There is a shared fireplace in the sitting room.",
  "Parking for three cars is free.",
  "Half the price is paid to book. It is returned if the guest cancels 7 days before the stay.",
];

export const BRAND = {
  name: "Pine Veranda", industry_slug: "hospitality", location: "Mukteshwar, Uttarakhand",
  facts: FACTS.join("\n"), contact: "WhatsApp only", voice: "Warm, plain and unhurried",
};

export const BRIEFS = [
  { id: "republic-day", goal: "Fill our rooms for the Republic Day weekend", post_from: "2026-12-28", post_until: "2027-01-20", stay: "2027-01-23" },
  { id: "valentine", goal: "Get couples to book a Valentine's weekend stay", post_from: "2027-01-15", post_until: "2027-02-10", stay: "2027-02-13" },
  { id: "dinner", goal: "Get more of our guests to order the home-cooked dinner", post_from: "2027-01-04", post_until: "2027-01-24", stay: "" },
];

/** For trying changes. It is never part of a comparison, so the scored goals are not used for tuning. */
export const PRACTICE = { id: "practice", goal: "Fill quiet weekdays in March", post_from: "2027-02-01", post_until: "2027-02-24", stay: "2027-03-10" };

type Brand = typeof BRAND;
const made = (brand: Omit<Brand, "facts" | "contact" | "voice">, facts: string[]) => ({ facts, brand: { ...brand, facts: facts.join("\n"), contact: "WhatsApp only", voice: "Warm and plain" } });
/** Other kinds of business, all made up. Added after the first full test, and never used for tuning. */
export const OTHERS = [
  { id: "clinic", goal: "Get parents to book a dental check-up for their children in the school holidays", post_from: "2027-01-04", post_until: "2027-01-24", stay: "",
    ...made({ name: "Little Lamp Dental", industry_slug: "clinic", location: "Indore, Madhya Pradesh" }, ["A child's check-up costs ₹400 and takes about 30 minutes.", "A parent can stay in the room the whole time.", "The clinic is open Monday to Saturday, 10 am to 7 pm.", "Two dentists work here.", "Bring any old dental reports.", "Parking is on the street."]) },
  { id: "restaurant", goal: "Get more families to come for lunch on Sundays", post_from: "2027-01-04", post_until: "2027-01-24", stay: "",
    ...made({ name: "Copper Ladle", industry_slug: "restaurant", location: "Kochi, Kerala" }, ["Sunday lunch is a set meal for ₹280 a person.", "Lunch is served from 12 to 3:30 pm.", "The set meal is vegetarian. Fish curry is ₹120 extra.", "There are 14 tables.", "Tables for six or more must be booked one day before.", "Two high chairs are available for small children."]) },
  { id: "coaching", goal: "Fill the new evening batch for class 10 maths", post_from: "2027-01-04", post_until: "2027-01-24", stay: "",
    ...made({ name: "Second Bench Maths", industry_slug: "education", location: "Nagpur, Maharashtra" }, ["The evening batch is for class 10 maths only.", "Classes are Monday, Wednesday and Friday, 6 to 7:30 pm.", "The batch has 15 seats.", "The fee is ₹1,800 a month.", "The first class is free to attend.", "There is a written test every second Friday."]) },
];
