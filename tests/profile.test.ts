import { describe, expect, it } from "vitest";
import { filterMedia, refuse, sniff } from "@/lib/media";
import { pdfParts, provenFacts } from "@/lib/pdf-facts";
import { agentFacts, factsFrom, FACTS_LIMIT, money, priceRows, profileSchema, readProfile, stepsFor, TRADES, type SavedFact } from "@/lib/profile";
import { industries } from "@/seed/industries";

const p = readProfile({
  about: "A family homestay with a veranda.", location: "Kasauli", contact: "WhatsApp", terms: "50% advance.\n\nNo refunds after check-in.",
  answers: { capacity: "4 rooms, 10 guests", unknown: "x" },
  offerings: [{ name: "Valley room", price: "3500", unit: "a night", note: "Breakfast included" }, { name: "Valley room", price: "", unit: "", note: "" }, { name: " ", price: "1", unit: "", note: "" }],
});
const saved = (yes: string[] = []): SavedFact[] => factsFrom(p, "hospitality").map((f) => ({ ...f, confirmed_at: yes.includes(f.key) ? "2026-12-22" : null }));

describe("facts from a profile", () => {
  it("makes one statement for each thing the owner typed", () => {
    expect(factsFrom(p, "hospitality").map((f) => [f.key, f.text])).toEqual([
      ["about", "A family homestay with a veranda."], ["location", "Location: Kasauli"], ["answer:capacity", "Rooms and guests: 4 rooms, 10 guests"],
      ["offering:valley-room", "Valley room: ₹3,500 a night. Breakfast included"], ["offering:valley-room-2", "Valley room"],
      ["term:50-advance", "50% advance."], ["term:no-refunds-after-check-in", "No refunds after check-in."], ["contact", "How to book or ask: WhatsApp"],
    ]);
  });
  it("gives agents nothing that is not confirmed", () => {
    expect(agentFacts(saved())).toEqual({ facts: "", location: "", contact: "", left: [] });
    expect(agentFacts(saved(["about", "contact"]))).toEqual({ facts: "A family homestay with a veranda.", location: "", contact: "WhatsApp", left: [] });
    expect(priceRows(saved())).toEqual([]);
    expect(priceRows(saved(["offering:valley-room"]))).toEqual([{ name: "Valley room", price: "₹3,500", unit: "a night", section: "offerings" }]);
  });
  it("lists a price once, with its unit in whole words", () => {
    const fact = (text: string) => ({ text, section: "offerings", confirmed_at: "t" });
    expect(priceRows([fact("Valley room: ₹4,200 a night. Breakfast included"), fact("Valley Room: Rs. 4,000 a night for two guests, breakfast included"), fact("Garden room: Rs. 3,400 a night for two guests, breakfast included")]))
      .toEqual([{ name: "Valley room", price: "₹4,200", unit: "a night", section: "offerings" }, { name: "Garden room", price: "Rs. 3,400", unit: "a night for two guests", section: "offerings" }]);
  });
  it("says which facts did not fit, and never cuts one in half", () => {
    const many: SavedFact[] = Array.from({ length: 40 }, (_, i) => ({ key: `m${i}`, section: "menu", text: `Dish ${i} ${"x".repeat(90)}`, confirmed_at: "t" }));
    const out = agentFacts([...many, { key: "about", section: "details", text: "Who we are", confirmed_at: "t" }]);
    expect(out.facts.length).toBeLessThanOrEqual(FACTS_LIMIT);
    expect(out.facts.startsWith("Who we are")).toBe(true);
    expect(out.facts.split("\n").length + out.left.length).toBe(41);
  });
  it("writes prices the Indian way and keeps other wording", () => {
    expect(["3500", "Rs. 1,25,000", "₹ 99.50", "On request"].map(money)).toEqual(["₹3,500", "₹1,25,000", "₹99.5", "On request"]);
  });
  it("has questions for every industry that is ready, and a menu only where it makes sense", () => {
    for (const i of industries.filter((x) => x.is_ready)) expect(TRADES[i.slug]?.asks.length, i.slug).toBeGreaterThanOrEqual(4);
    expect(new Set(Object.values(TRADES).map((t) => t.asks.map((a) => a.label).join())).size).toBe(8);
    expect(stepsFor("restaurant").map((s) => s.key)).toContain("menu");
    expect(stepsFor("clinic").map((s) => s.key)).not.toContain("menu");
  });
  it("refuses long or malformed values", () => {
    expect(profileSchema.safeParse({ ...p, colours: { main: "red", second: "#ffffff" } }).success).toBe(false);
    expect(profileSchema.safeParse({ ...p, about: "x".repeat(1501) }).success).toBe(false);
    expect(profileSchema.safeParse(p).success).toBe(true);
  });
});

describe("facts from a PDF", () => {
  const doc = "Tariff 2027. Valley room Rs. 3,500 per night,\nbreakfast included. Check-out 11 am.";
  const f = (text: string, quote: string) => ({ section: "offerings" as const, text, quote });
  it("keeps only what the document says, once", () => {
    expect(provenFacts([
      f("Valley room: ₹3,500 a night", "Valley room Rs. 3,500 per night"),
      f("Valley room: ₹3,500 a night", "valley ROOM rs 3,500 per night"),
      f("Valley room: ₹4,500 a night", "Valley room Rs. 3,500 per night"),
      f("Has a pool", "outdoor pool"), f("Breakfast is included", "breakfast included"), f("No quote", ""),
    ], doc).map((x) => x.text)).toEqual(["Valley room: ₹3,500 a night", "Breakfast is included"]);
  });
  it("splits long text without losing the middle, and says when some was not read", () => {
    const long = Array.from({ length: 300 }, (_, i) => `Line ${i} of the tariff card.`).join("\n");
    const { parts, unread } = pdfParts(long);
    expect(parts.join("\n")).toBe(long);
    expect(unread).toBe(false);
    expect(parts.every((x) => x.length <= 7000)).toBe(true);
    expect(pdfParts("word ".repeat(9000)).unread).toBe(true);
  });
});

describe("uploads", () => {
  const bytes = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
  it("reads the real type from the file, not its name", () => {
    expect([sniff(new Uint8Array([0xff, 0xd8, 0xff, 0])), sniff(bytes("\x89PNG\r\n")), sniff(bytes("RIFF0000WEBP")), sniff(bytes("%PDF-1.7")), sniff(bytes("<svg onload=x>")), sniff(bytes("MZ"))])
      .toEqual(["image/jpeg", "image/png", "image/webp", "application/pdf", null, null]);
  });
  it("explains why a file is refused", () => {
    expect(refuse(null, 5)).toMatch(/not a JPG/);
    expect(refuse("application/pdf", 9e6)).toBe("PDFs can be up to 4 MB. This one is 8.6 MB.");
    expect(refuse("image/jpeg", 9e6)).toBeNull();
  });
  it("searches names, labels and albums", () => {
    const all = [{ album: "rooms" as const, name: "a.jpg", label: "Valley view", favourite: true }, { album: "food" as const, name: "dosa.jpg", label: "", favourite: false }];
    expect(filterMedia(all, { q: "valley room", album: "", favourite: false })).toEqual([all[0]]);
    expect(filterMedia(all, { q: "", album: "food", favourite: true })).toEqual([]);
  });
});
