# How I cut 44 agents to 5

This is my thinking, step by step.
Claude Code helped me compare the options and wrote the code. The final call on each point is mine.

## First, why should I cut?
I had 44 agents and 440 skills. It looks big. But is it useful?

- In one real run, three agents made almost the same plan.
- Three other agents repeated the same facts.
- Every time I add a new kind of business, I need more agents.

So I was paying for repeats, and it would only get bigger.

## The difficult part
Sabhya is not for one business. It is for a clinic, a shop, a restaurant, a school, a loan company, a homestay, anyone.
So how do I cut, and still have it work for everyone?

**If I delete the business agents?**
15 of my 44 agents were for kinds of business. If I just delete them, a clinic loses its safety rules. A post can say "100% cure" and nobody stops it. So I can't do that.

**If I keep them?**
Most businesses needed two agents, one to guide and one to check. If I add 10 more businesses, that is 20 more agents. It never stops.

**If I group them and call it 5 teams?**
Then 44 agents are still running inside. I only changed the names. That is not a cut.

**If I put every rule in every agent?**
Then a tea shop's post is written by an agent that is also reading loan rules and medicine rules. Too much to read, and it mixes things up.

So I asked a different question. What changes from one business to another?

**The work does not change.** Every business needs someone to find facts, plan, write, check and pick a time.
**Only the knowledge changes.** A clinic can't promise a cure. A loan company can't promise approval.

So the work stays as agents. The knowledge becomes a file, called a playbook.
That is how I cut.

## What happens for a clinic now?
Before, a short clinic campaign used 14 agents with 140 skills. A full one used 27 agents with 270 skills.
Now it uses 5 agents, 40 skills and the clinic playbook.

- The Researcher reads: write for the person arranging care for a child or a parent.
- The Writer reads: replace medical terms with everyday words.
- The Editor reads: reject words that promise a cure.

For a loan company, the same 5 agents work. Only the file changes.

**What if a gym comes tomorrow?**
It works from the first day with the general playbook. When I want gym rules, I add one file, and a small change in the code so the app knows "gym" and opens that file.
Before, I had to make new agents. Now the number stays 5.

## How many should I keep?

**If I make it 8?**
Then I need separate writers for posts, carousels and reels. But they all do one job, which is writing. Only the rules are different.

**If I make it 7?**
I can add a separate rule checker and a separate reel writer. The rule checker reads the same draft as the Editor, so the same work happens twice.

**If I make it 5?**
Every business has the same five jobs: find facts, plan, write, check, schedule. One agent for one job. If something is wrong, I know who did it.

**If I make it 4?**
I can join the Scheduler with the Strategist, because dates are part of a plan. But the best time depends on the finished post, and the plan comes before the post.

**If I make it 1?**
One big prompt does everything. Cheap and simple. But it checks its own work. I tested it, and it did well. See Results.

So I chose 5.

## Who are the 5?
1. **Researcher** finds what is true. If something is missing, it asks the owner.
2. **Strategist** makes one plan.
3. **Writer** writes all the posts.
4. **Editor** finds what is wrong. It does not rewrite.
5. **Scheduler** gives the day, the time and two ready replies.

There are no small agents hiding inside them. When the Writer works, it is one call to the AI.

## Is it really a cut?
- 44 agents became 5.
- 440 skills became 40.
- The code that picked agents from the 44 is deleted.
- The number of agents is now the same for every business.

But I should say this clearly: not everything was thrown away. The useful business, channel and format rules moved to playbooks, 167 lines in total. One campaign only opens the files it needs.

## How did I cut 440 skills to 40?
For each skill I asked, in this order:

1. **Is code already checking it?** Then remove it.
2. **Is another skill saying the same thing?** Then join them.
3. **Is it only for some businesses, or only for Instagram, or only for reels?** Then it is not a skill. Move it to that playbook.
4. **Does every business need it for one of the five jobs?** If yes, keep it. If no, remove it.

What happened:
- 20 stayed
- 87 were joined
- 189 moved to playbooks
- 144 were removed

Now each agent has 8 skills, and a clinic and a restaurant use the same 40. Every old skill is listed in `skills_cut.md`.

## How will I manage the skills after this?
If I keep adding, it becomes 440 again. So the limit is fixed: 5 agents, 8 skills each. A test fails if the number changes.

- New skill for everyone? One old skill has to go out.
- New rule for one kind of business? It goes in that playbook, not in the agents.
- Something code can check, like the length of a post? Then code does it.

## What is a playbook?
A skill is how to do the work, like "put the main point in the first line".
A playbook is what to know for this case, like "how a reel works" or "what a clinic must never say".

I have 16. One for the company, one for the workflow, three for channels, two for formats, one for local languages, and eight for kinds of business.
The eight are clinic, finance, education, property, shop, restaurant, agency, and a general one for everyone else.

Each playbook has parts. The Editor reads the safety part. The Scheduler never sees it.

There were 70 safety rules. I kept all 70, word for word. If I lose one, a clinic can post something that hurts a patient.
There were 80 tips. I kept 48.

## Who picks the playbook, AI or code?
If AI picks, it costs one more call, and it can pick wrong.
The owner already told us the business, the channel and the format. There is nothing to guess.
So code picks.

## When do they stop?
If the Editor and the Writer keep sending a post back and forth, it never ends and the free limit is gone.
So the Writer writes once. The Editor checks once. The Writer corrects once.
Then code checks. If something is still wrong, the owner sees a warning.

What I lose: maybe a second correction would fix it.

## Why no debate?
Before, one agent gave ideas, one attacked them, and one decided.
It made more text. I had no proof that it made better posts.
Now one agent plans and another one checks.

## Why not MCP?
MCP is for connecting to outside tools. My app does not post to Instagram or read any calendar yet.
If I add it now, it is extra code for nothing. I will add it when there is something to connect.
Till then, plain text files are enough. Anyone can open them and read what each agent is told.

## How will I know the cut worked?
I made this rule before the final test:

- Same made-up homestay, same three goals, same AI model
- Three runs of each goal, for the old team and the new team
- The new team must pass at least as many drafts
- And it must use at least 40% fewer tokens

If the posts get worse, the cut failed. Cheaper does not matter then.

## What went wrong while doing it
**The first test of the new team used more tokens, not less.** 18,719, and the old team used 17,248 for the same goal.
The Writer now writes all the posts in one go. The reel came back with too few scenes, so the full reply was rejected, and all three posts were written again.
First I moved the reel rule next to the reel. It helped a little, but not enough.
Then I found the real problem: one bad draft was sending back all three. Now only the bad draft goes back.
I tested this on a separate practice goal. If I fix things by looking at the test goals, the test is not fair.

**The free AI was busy many times** (error 503). The test now waits and continues. It is the same for both teams.

**In the first full test, one run got stuck.** The reel caption was a little shorter than the 40 words I asked for. The Writer corrected it, and it was still short. The app refused it and asked again, until all 14 calls were gone.
I had said "correct once", but my code did not really stop at one. Now it does. If the correction is still not complete, the owner gets a warning.

**My scoring was also wrong.** It counted the drafts of that stuck run as passed, but the final check never ran on them. Now an unfinished run gets zero.

## Results

**First full test: the cut failed my rule.** Homestay, three goals, three runs each.

- Old 44 agents: 23 of 27 drafts passed, 14,981 tokens for one campaign on average
- New 5 agents: 23 of 27 drafts passed, 13,524 tokens
- One big prompt: 27 of 27 passed, 2,305 tokens

The new team passed the same number of drafts, but it used only 10% fewer tokens. I wanted 40%. One of its nine runs did not finish.
The repeats did go away. The old team repeated about 4 facts in each campaign, the new team repeated 0.

One big prompt did better than both teams on my checks. But the two teams also have an Editor who can mark a line as untrue, and the one prompt has nobody to do that. So its score is easier to get.

**Second test, after I fixed the stuck run: better, but it still misses my rule.** Same homestay, same goals, three runs each.

- New 5 agents: 24 of 27 drafts passed, 9,660 tokens
- That is 36% fewer tokens than the old team. I wanted 40%.
- All nine runs finished, with 6 AI calls each. The old team needed about 14.

The three drafts that failed are the same thing: the reel for the dinner goal has a short caption. The owner sees a warning.
I fixed the code after seeing the first result, so this second result is a little less strict. That is why both are here.

I am not changing 40% to 35% to make it pass. I missed it.

**Does it work for another business?** I made up a clinic, a restaurant and a coaching class, and never used them while fixing.
The free Gemini limit for the day was finished, so these runs use Groq, the backup AI. I don't mix these numbers with the homestay ones.

- Clinic: 5 agents and the clinic playbook, 3 of 3 drafts passed, 8,946 tokens
- Restaurant and coaching class: still running. I will add them, good or bad.

But passing my checks does not mean the post is perfect. One clinic draft says "tap the link in our bio". Nobody told us there is a link, and neither the Editor nor the code caught it.

## What I still don't know
- Is 5 better than one good prompt?
- Can one Writer make reels as well as a separate reel writer?
- The loan company playbook is ready, but the app does not let a loan company sign up yet.
- Homestays still use the general playbook. They should get their own.
