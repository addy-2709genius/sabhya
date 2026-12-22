# Sabhya

An open-source council of AI agents that plans a small business's marketing. The owner gives facts and photos, watches the agents work, and approves what comes out: posts, carousels and short reels, ready to download.

Sabhya never posts to social media. You download each file and post it yourself.

![A finished campaign in Sabhya](public/shots/campaign.png)

Built with Claude Code, starting on 22 December 2026. More screens are in [docs/screenshots](docs/screenshots). Every business shown is made up, and drawings stand in for photos.

## What it does

**Your business**
- Sign up, confirm by email, reset a password
- Eight kinds of business, each with its own questions: hotels, restaurants, shops, clinics, education, property, agencies, and any other
- Answers save as you type. Brand colours can be read from your logo
- Upload a price list as a PDF. AI finds the facts in it, up to 12 times a day
- **Agents see a fact only after you confirm it**
- Media Corner keeps photos in private storage, with albums, labels, search and favourites. Photos are never sent to an AI

**Campaigns**
- Type a goal, or ask for three suggestions made from your facts and coming dates
- Five agents work one after another: Researcher, Strategist, Writer, Editor, Scheduler. Each has 8 skills
- Code picks the playbooks for the business, channels and formats. This costs no AI call
- The Editor checks the drafts, the Writer corrects them once, and code makes the final check. You can pause, comment and change direction
- The run stops to ask if a fact is missing. You can answer or skip
- A draft fails the check if its public words do not mention what the goal is about
- Code flags prices, percentages, deadlines and risky phrases that your facts do not support, whatever the AI says
- Posts that ask for bookings are dated at least 14 days before the stay. If that is too late, you are told. The 14 days is our own rule of thumb
- A decision log shows what was chosen, by whom, why, and with which AI model
- Limits per run: 14 AI calls and 60,000 tokens for three drafts, 16 calls and 80,000 tokens for four

**Finished files**
- Images from your real photos in five layouts and three sizes. Code only crops a photo and puts words, a shade or a colour over or beside it
- Prices on images come only from confirmed facts. Text is never cut off, and long text blocks the download until you shorten it
- Reels of 15 to 30 seconds from 4 to 8 photos, made in your browser as an MP4. They have no sound
- Edit, approve or reject each draft. Every version is kept
- A calendar to move posts and mark them as posted

**Safety**
- Row Level Security on all 19 tables and on the photo storage, with tests that one user cannot reach another's data or files
- Gemini first, then a lighter Gemini model, then Groq. The live room says which AI was used and why. If all are out, the run pauses and keeps its work

## What does not work yet

- Publishing to social media, sound in reels, and AI video. They are not built
- There is no hospitality playbook yet, so a hotel uses the general one
- Making a reel needs a browser that can encode H.264. It was tested in Chrome only
- Web research. Agents use what the owner gives, plus the model's general knowledge
- Runs with the page closed. A run moves forward only while its live room is open, and continues when reopened
- Scoring how good a post is to read. The benchmark counts only what code can check

## Tested so far

The first version, with 44 agents, was built on 22 December 2026 and is kept at the tag `v1-44-agents`. It was tested that day with a made-up homestay in desktop Chrome: sign-up form, confirmation link, onboarding, uploads, PDF reading, suggestions, a quick campaign, images, a carousel, a reel, and the calendar. All 27 pages were opened at computer and phone widths.

On 23 December 2026 the team was cut to 5 agents. [decision_cut.md](decision_cut.md) says how and why, [skills_cut.md](skills_cut.md) lists what happened to all 440 skills, and `bench/results` holds the real runs. The cut missed its own target: it used 36% fewer tokens, not 40%. The screens in docs/screenshots still show the first version.

Not tested: four drafts with real AI, a campaign through the screens with the new team, most kinds of business with real AI (a homestay and a clinic were tried with the new team, in the benchmark only), the delivery of confirmation and reset emails, Safari, Firefox, a real phone, and screen readers. A reel took from 7 to 62 seconds to make on the same computer, depending on how busy it was.

## Set up

You need Node 22 or newer, a new Supabase project, and free Gemini and Groq API keys.

1. `npm install`
2. `cp .env.example .env.local`, then fill in the blanks. The file says where each value comes from
3. `npm run db:push` creates the tables
4. `npm run db:seed` loads the agents, skills and industries, then prints the counts from the database. It is safe to run again
5. `npm run test:live` checks on your project that one user cannot reach another's data or photos. It makes two temporary users and deletes them
6. `npm run dev`, then open http://localhost:3000

### Email settings in Supabase

Supabase's built-in email sends at most **2 emails an hour**, and only to people in your own Supabase organisation. Anyone else cannot confirm an account or reset a password until you add your own email service. (Source: [Supabase SMTP docs](https://supabase.com/docs/guides/auth/auth-smtp), read on 22 December 2026.)

1. **Authentication > URL Configuration**: set Site URL to your site's address. Under Redirect URLs, add `http://localhost:3000/**` and `https://your-site/**`
2. **Authentication > Emails > SMTP Settings**: before the public uses the site, add an email service. Supabase then allows 30 emails an hour, and you can raise that
3. For local testing only, you can turn off "Confirm email" under **Authentication > Sign In / Providers > Email**
4. When you deploy, set `NEXT_PUBLIC_SITE_URL` to the site's address

## Checks

| Command | What it checks |
|---|---|
| `npm test` | Data isolation on every table, upload rules, AI fallback, limits, resume, claims and goal rules, layouts, reels, draft changes, calendar, decision log, seed data |
| `npm run test:live` | Data and file isolation on your real Supabase project |
| `npm run check:skills` | 5 agents, 40 skills, and nothing missing, repeated or unread in the team folder |
| `npm run bench -- <label>` | Three real campaigns with one fixed model. Uses your free AI quota, not your database |
| `npm run typecheck`, `npm run lint`, `npm run build` | Code health |

## How it fits together

- `lib/llm.ts` is the only file that calls an AI provider
- `lib/items.ts` holds the rules for changing a draft. `lib/decisions.ts` builds the decision log from saved steps, so the `decision_log` table stays empty
- `team/agents/` holds the 5 agents and their skills. `team/playbooks/` holds what they share. `lib/team.ts` reads both
- `lib/engine/plan.ts` holds the fixed order of work. `advance.ts` runs one step. `lib/engine/owner.ts` holds the questions and booking dates
- `lib/profile.ts` holds the onboarding questions and turns answers into facts
- `lib/design.ts` lays out images and reel frames as plain data. `lib/paint.ts` draws them. `lib/make-video.ts` makes the MP4
- `lib/engine/goal.ts` checks that drafts serve the goal
- `seed/` holds the industry rules and blocked phrases
- `bench/` runs the same goals with one model, for this team or for one prompt. `bench/run-44.ts.txt` is the version that ran the old team
- `supabase/migrations/` holds the tables and access rules

## Privacy and limits

- Supabase's free plan gives 1 GB of file storage and 500 MB of database, and pauses a project after a week without use. Sabhya allows 300 files and 200 MB for each business
- On Gemini's free tier, Google may use prompts to improve its products. The screens where you upload a PDF say so. Do not enter guest or patient details
- On 22 December 2026 the free tier allowed 20 requests a day and 5 a minute on `gemini-3.8-flash`. A run uses 5 or 6 calls, and more if a reply is rejected
- All users share the same free AI quota. Limit who can sign up before putting this online
- Groq's published limit for this model is about 8,000 tokens a minute, so backup steps may wait
- The claims check helps the owner. It is not legal advice

## Licence

[MIT](LICENSE)
