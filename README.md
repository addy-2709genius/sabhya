# Sabhya

A small team of AI agents that plans and drafts marketing for a business while the owner watches, comments and redirects.

Built with Claude Code, starting on 22 December 2026. Phases 1, 2 and 5 of 7 are built. Phases 3 and 4 were skipped for now.

## What works

- Sign up, sign in, and set up a hospitality business
- 44 agents with 10 skills each, loaded from `agents-and-skills-44/agents.json`. Each agent is sent only its own skills
- Type a goal and posting dates, then choose channels, formats, and a quick or full run
- Code picks the agents, using the `when` and `core` values in the file. This costs no AI call
- Agents work in five stages: discover, strategy, create, refine, publish
- The run pauses if agents need facts from the owner. Answer or skip each question
- Posts that ask for bookings are dated at least 14 days before the stay. If that is too late, the owner is told. The 14 days is our own rule of thumb
- Reels are 15 to 30 seconds, with at least 4 scenes and a full caption
- A library page with every agent and skill, with search and filters
- A live room showing waiting, working and done, taken from saved steps
- Pause, resume, comment and change direction
- Every step is saved. A stopped run continues without repeating finished AI work
- Limits per run: 26 AI calls and 80,000 tokens for a quick run, 50 calls and 160,000 tokens for a full run. Both are shown on screen
- Gemini first. If the main model is busy or at its limit, a lighter Gemini model is tried, then Groq. The live room says which AI was used and why. If all are out, the run pauses and says so
- Edit, approve or reject each draft when the run ends. Every version is kept and can be used again. Prices and risky wording are checked again after an edit
- A calendar with month and week views, in India time. It shows days the agents suggested and times you set
- A decision log for each run: what was chosen, by whom, why, and with which AI model
- Missing facts are listed as questions for the owner
- Prices, percentages, deadlines and risky phrases that are not backed by the business details are flagged by code, whatever the AI says
- Row Level Security on all 16 tables

## What does not work yet

- Brand colours, logo and photo uploads (Phase 3), and finished designs (Phase 4)
- 32 of the 44 agents have not worked in a real run yet. The library page marks the ones that have
- The agents file has no hospitality agents, so a villa or hotel uses the local business guide
- Industries other than hospitality (Phase 6)
- Quality scoring (Phase 7). There is no evidence yet that this beats one good prompt
- Publishing to social media. It is not built
- Finished videos. Reels are scripts and storyboards
- Web research. Agents use only what the owner writes, plus the model's general knowledge
- Runs with the page closed. A run moves forward only while its live room is open, and continues when reopened

## Tested so far

On 22 December 2026, two quick runs finished with real AI and the 44-agent team. 12 agents worked in each, on Gemini Lite and Groq. A full run has not been done with real AI, only with test replies. No run has been done entirely on the main Gemini model. Supabase Realtime has not been checked by itself. If it is unavailable, the live room checks for changes every 4 seconds.

## Set up

You need Node 22 or newer, a new Supabase project, and free Gemini and Groq API keys.

1. `npm install`
2. `cp .env.example .env.local`, then fill in the blanks. The file says where each value comes from
3. `npm run db:push` creates the tables
4. `npm run db:seed` loads the agents, skills and industries, then prints the counts from the database. It is safe to run again
5. `npm run test:live` checks on your project that one user cannot read another's data. It makes two temporary users and deletes them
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
| `npm test` | Data isolation on every table, AI fallback, limits, resume, claims rules, draft changes, calendar, decision log, seed data |
| `npm run check:skills` | Missing fields, duplicates and near-duplicates in agents and skills |
| `npm run typecheck`, `npm run lint`, `npm run build` | Code health |

## How it fits together

- `lib/llm.ts` is the only file that calls an AI provider
- `lib/items.ts` holds the rules for changing a draft. `lib/decisions.ts` builds the decision log from saved steps, so the `decision_log` table stays empty
- `lib/engine/plan.ts` decides the next step from saved steps. `advance.ts` runs one step
- `lib/engine/select.ts` picks the agents for a company. `lib/engine/owner.ts` holds the questions and booking dates
- `agents-and-skills-44/` holds the agents and skills. `seed/` holds the industry rules
- `supabase/migrations/` holds the tables and access rules

## Privacy and limits

- On Gemini's free tier, Google may use prompts to improve its products. The set-up screen says so. Do not enter guest details
- On 22 December 2026 the free tier allowed 20 requests a day and 5 a minute on `gemini-3.8-flash`. A quick run uses about 14 calls and a full run about 25, so most work falls to Gemini Lite and Groq after one run
- All users share the same free AI quota. Limit who can sign up before putting this online
- Groq's published limit for this model is about 8,000 tokens a minute, so backup steps may wait
- The claims check helps the owner. It is not legal advice

## Credits

Inspired by [Sabhaa](https://github.com/AnuragSinghParihar/sabhaa) by Anurag Singh Parihar, a council of AI agents for small-business marketing. Sabhya's code was written separately, with [Claude Code](https://claude.com/claude-code).

## Licence

[MIT](LICENSE)
