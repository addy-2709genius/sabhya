# Sabhya

A small team of AI agents that plans and drafts marketing for a business while the owner watches, comments and redirects.

Work started: 22 December 2026. Current stage: Phase 2 of 7.

## What works

- Sign up, sign in, and set up a hospitality business
- Type a goal and posting dates. A coordinator picks from 5 agents and gives its reasons
- Research, plan, drafts, up to 2 revision rounds, then a claims check
- A live room showing waiting, working and done, taken from saved steps
- Pause, resume, comment and change direction
- Every step is saved. A stopped run continues without repeating finished AI work
- Limits per run: 12 AI calls and 60,000 tokens, both shown on screen
- Gemini first. If the main model is busy or at its limit, a lighter Gemini model is tried, then Groq. The live room says which AI was used and why. If all are out, the run pauses and says so
- Edit, approve or reject each draft when the run ends. Every version is kept and can be used again. Prices and risky wording are checked again after an edit
- A calendar with month and week views, in India time. It shows days the agents suggested and times you set
- A decision log for each run: what was chosen, by whom, why, and with which AI model
- Missing facts are listed as questions for the owner
- Prices, percentages and risky phrases that are not backed by the business details are flagged by code, whatever the AI says
- Row Level Security on all 16 tables

## What does not work yet

- Brand colours, logo and photo uploads (Phase 3), and finished designs (Phase 4)
- The other 39 agents, and more than 10 skills (Phase 5). All 10 are marked "draft" until checked in real runs
- Industries other than hospitality (Phase 6)
- Quality scoring (Phase 7). There is no evidence yet that this beats one good prompt
- Publishing to social media. It is not built
- Finished videos. Reels are scripts and storyboards
- Web research. Agents use only what the owner writes, plus the model's general knowledge
- Runs with the page closed. A run moves forward only while its live room is open, and continues when reopened

## Tested so far

One full run has finished with real AI on a hosted Supabase project: eight steps on Groq and one on Gemini Lite. A full run on the main Gemini model has not been done. Supabase Realtime has not been checked by itself. If it is unavailable, the live room checks for changes every 4 seconds.

## Set up

You need Node 22 or newer, a new Supabase project, and free Gemini and Groq API keys.

1. `npm install`
2. `cp .env.example .env.local`, then fill in the blanks. The file says where each value comes from
3. `npm run db:push` creates the tables
4. `npm run db:seed` adds the agents, skills and industries. It is safe to run again
5. `npm run test:live` checks on your project that one user cannot read another's data. It makes two temporary users and deletes them
6. `npm run dev`, then open http://localhost:3000

By default Supabase asks new users to confirm their email. For local testing you can turn that off under Authentication > Sign In / Providers > Email.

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
- `seed/` holds the agents, skills and industry rules
- `supabase/migrations/` holds the tables and access rules

## Privacy and limits

- On Gemini's free tier, Google may use prompts to improve its products. The set-up screen says so. Do not enter guest details
- On 22 December 2026 the free tier allowed 20 requests a day and 5 a minute on `gemini-3.8-flash`. One run uses 6 to 12, so most work falls to Gemini Lite and Groq after two or three runs
- All users share the same free AI quota. Limit who can sign up before putting this online
- Groq's published limit for this model is about 8,000 tokens a minute, so backup steps may wait
- The claims check helps the owner. It is not legal advice
