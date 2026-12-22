import { addDays } from "./calendar";

/**
 * Occasions Sabhya can recognise in a goal. `on` gives the date only where it is the same every year or can be
 * worked out from the calendar. Festivals that follow the moon have no date here, because a guess could be wrong.
 */
type Occasion = { name: string; words: RegExp; on?: string[] | ((year: number) => string) };

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const nthSunday = (y: number, m: number, n: number) => iso(y, m, 1 + ((7 - new Date(Date.UTC(y, m - 1, 1)).getUTCDay()) % 7) + 7 * (n - 1));

export const OCCASIONS: Occasion[] = [
  { name: "New Year", words: /\bnew[\s-]?years?\b|\bnye\b|नव\s?वर्ष|नया साल|नए साल|नये साल/i, on: ["12-31", "01-01"] },
  { name: "Christmas", words: /\bchristmas\b|\bx-?mas\b|क्रिसमस/i, on: ["12-25"] },
  { name: "Republic Day", words: /\brepublic\s?day\b|गणतंत्र/i, on: ["01-26"] },
  { name: "Valentine’s Day", words: /\bvalentine/i, on: ["02-14"] },
  { name: "Women’s Day", words: /\bwom[ae]n['’]?s\s?day\b/i, on: ["03-08"] },
  { name: "Mother’s Day", words: /\bmother['’]?s\s?day\b/i, on: (y) => nthSunday(y, 5, 2) },
  { name: "Father’s Day", words: /\bfather['’]?s\s?day\b/i, on: (y) => nthSunday(y, 6, 3) },
  { name: "Friendship Day", words: /\bfriendship\s?day\b/i, on: (y) => nthSunday(y, 8, 1) },
  { name: "Independence Day", words: /\bindependence\s?day\b|स्वतंत्रता/i, on: ["08-15"] },
  { name: "Teachers’ Day", words: /\bteacher['’]?s['’]?\s?day\b/i, on: ["09-05"] },
  { name: "Gandhi Jayanti", words: /\bgandhi\s?jayanti\b/i, on: ["10-02"] },
  { name: "Diwali", words: /\bd(?:iw|eep)av?ali\b|\bdiwali\b|दिवाली|दीवाली|दीपावली/i },
  { name: "Holi", words: /\bholi\b|होली/i },
  { name: "Eid", words: /\beid\b|\bid-ul\b|ईद/i },
  { name: "Navratri", words: /\bnavratr[ia]\b|\bgarba\b|नवरात्र/i },
  { name: "Dussehra", words: /\bdussehra\b|\bdasara\b|दशहरा/i },
  { name: "Durga Puja", words: /\bdurga\s?puj[ao]\b|\bpujo\b/i },
  { name: "Ganesh Chaturthi", words: /\bganesh\w*\b|\bganpati\b|गणेश/i },
  { name: "Raksha Bandhan", words: /\braksha\s?bandhan\b|\brakhi\b|राखी|रक्षा ?बंधन/i },
  { name: "Janmashtami", words: /\bjanmashtami\b|जन्माष्टमी/i },
  { name: "Onam", words: /\bonam\b|ഓണം/i },
  { name: "Pongal", words: /\bpongal\b|பொங்கல்/i },
  { name: "Makar Sankranti", words: /\bsankranti?h?i?\b|संक्रांति/i },
  { name: "Lohri", words: /\blohri\b|लोहड़ी/i },
  { name: "Baisakhi", words: /\b[bv]aisakhi\b|बैसाखी/i },
  { name: "Easter", words: /\beaster\b/i },
];

const datesIn = (o: Occasion, year: number) => (typeof o.on === "function" ? [o.on(year)] : (o.on ?? []).map((d) => `${year}-${d}`));

/** Occasions with a certain date, soonest first. */
export function upcoming(today: string, days: number) {
  const last = addDays(today, days);
  const year = Number(today.slice(0, 4));
  return [year, year + 1].flatMap((y) => OCCASIONS.flatMap((o) => datesIn(o, y).map((date) => ({ name: o.name === "New Year" && date.endsWith("12-31") ? "New Year’s Eve" : o.name, date }))))
    .filter((o) => o.date > today && o.date <= last).sort((a, b) => a.date.localeCompare(b.date));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Finds “31 December”, “Dec 31st” and so on for an occasion that has the same date every year. */
export function namesDate(o: Occasion, text: string) {
  return Array.isArray(o.on) && o.on.some((md) => {
    const [m, d] = md.split("-").map(Number);
    const month = `${MONTHS[m - 1]}[a-z]*`;
    return new RegExp(`\\b0?${d}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}\\b|\\b${month}\\s+0?${d}(?:st|nd|rd|th)?\\b`, "i").test(text);
  });
}
