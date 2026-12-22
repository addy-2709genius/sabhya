# 44 agents and 440 skills

Written on 22 December 2026 as the baseline for the 44-agent version. It is text only: an agent or skill counts as working after the app has loaded it and used it in a run.

## Format

    # id | Name | stage | when it runs | core
    One sentence: what this agent decides or produces.
    - skill-name: What to do.

- **stage**: discover, strategy, create, refine or publish, in that order.
- **when it runs**: `always`; `industry=...`; `channel=...`; `format=...`; `local` (the company writes in a language other than English). `&` means both must be true.
- **core**: include this agent in a quick run. Agents without it run only in a full run.

Industry names match `INDUSTRIES` in Sabhaa's `src/lib/company.ts`. For "Other" there is a guide but no compliance reviewer.

`agents.json` holds the same content, ready to load into a database. Change the .md files first, then make the JSON again, so the two do not drift apart.

The compliance skills are careful defaults, not legal advice.
