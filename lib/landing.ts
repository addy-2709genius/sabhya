/** Words and examples for the public page. Every business named here is made up. */
export const GITHUB = "https://github.com/addy-2709genius/sabhya";

export const STEPS = [
  ["Tell it about your business", "Add rooms or services, prices, photos and terms. Upload a PDF if you have one. Agents use a fact only after you confirm it."],
  ["Say what you want", "Type a goal such as “Fill the long weekend”. If you are not sure, Sabhya suggests three campaigns from your own facts."],
  ["Watch the council work", "Each agent takes its turn in front of you. You can pause them, answer a question or change direction."],
  ["Approve and post", "Edit the words, pick a layout for your photo, and download the image or reel. You post it yourself."],
] as const;

export const STAGE_WORDS = {
  discover: ["Discover", "They read your goal and facts, and ask about anything missing."],
  strategy: ["Strategy", "They argue over ideas. The chair makes the final plan."],
  create: ["Create", "They write the posts, carousels and reels."],
  refine: ["Refine", "They check every claim against your facts and fix the words."],
  publish: ["Publish", "They suggest days, times and replies. Posting stays with you."],
} as const;

export const EXAMPLES = [
  { business: "Pine Veranda, a homestay", image: "/examples/homestay.png", hook: "Tea tastes better at 1,900 metres", caption: "Breakfast is served on the veranda until 10, so there is no need to set an alarm. Message us on WhatsApp to ask about your dates." },
  { business: "Tamarind Table, a restaurant", image: "/examples/restaurant.png", hook: "The dosa we make only on Sundays", caption: "Stone-ground batter, left overnight, and a coconut chutney made while you wait. We open at 8." },
  { business: "Kite & Thread, a shop", image: "/examples/shop.png", hook: "Three cottons for the first warm week", caption: "Come and feel them before you choose. We will show you how each one washes." },
] as const;

export const INDUSTRIES = [
  ["Hotels and homestays", "Rooms, meals, stay dates and house rules"],
  ["Restaurants", "Menu, timings, food type and table booking"],
  ["Shops", "Products, stock, returns and delivery"],
  ["Clinics", "Services, visiting hours and careful health wording"],
  ["Education", "Courses, batches, fees and no promised results"],
  ["Property", "Listings, area, status and registration details"],
  ["Agencies", "Services, ways of working and client permission"],
  ["Any other business", "The questions every local business can answer"],
] as const;

export const QUESTIONS = [
  ["Does Sabhya post to Instagram for me?", "No. You download the image or video, copy the caption and post it yourself. The calendar reminds you what you planned and lets you mark it as posted."],
  ["Is it free?", "The code is free and open source. It is built for the free plans of Google Gemini, Groq and Supabase, which have daily limits. When a limit is reached, the work is saved and waits until you resume."],
  ["Will it invent things about my business?", "Agents are told to use only confirmed facts, and code checks prices, percentages, deadlines and risky phrases. AI can still make mistakes, so read each draft before you post it."],
  ["What happens to my photos?", "They stay in private storage that only your account can open. Sabhya does not send photos to an AI. Code places your real photo in the design without changing what it shows."],
  ["What is sent to the AI?", "Your goal, your confirmed facts and the text of PDFs you ask Sabhya to read. On Gemini’s free plan, Google may use that text to improve its products, so leave out guest or patient details."],
  ["Does it make videos?", "It makes 15 to 30 second reels from your own photos, with gentle movement and short text. It does not generate AI video, and the reels have no sound."],
] as const;
