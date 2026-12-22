# Sabhya: how I built it

A small business gives its facts and photos and types a goal.
AI agents plan and write the posts. Code checks them.
The owner approves, downloads and posts.
I made the plan and the rules. Claude Code wrote the code.

## 1. Start with 5 agents
I wanted 44 agents, but I did not start with 44.
I first asked for one full flow: login, 5 agents, 10 skills, one homestay.
If 5 don't work, 44 will not work either.

## 2. Which 5 agents
Researcher, Strategist, Writer, Critic and Compliance Checker.
I had a folder with 29 draft agents. I told Claude to use the good ones.
Claude joined them into these 5.

## 3. Why Supabase
I needed login, a database, photo storage and live updates.
Supabase gives all four in one place, for free.
It also keeps each business separate. I tested that one user cannot see another user's data.

## 4. Free AI only
I said no paid AI. Gemini works first, and Groq is the backup.
If both stop, the run pauses and saves the work.
It never shows fake output.

## 5. First problem: only the backup was working
Every step was using Groq, and I did not know why.
I asked Claude to find the real error first. Gemini was busy, and then the free limit was over.
Now it tries again, then uses a lighter Gemini, then Groq. It also shows the reason.

## 6. Second problem: the critic asked for a price
I never gave a price, but the critic wanted "pricing transparency".
That pushes the writer to make up a price.
So I made a rule: if a fact is missing, ask the owner.

## 7. Third problem: posts were too late
A New Year booking post is useless two days before New Year.
I asked for posts early enough for people to book.
Claude chose 14 days. It is a simple guess, not a tested number.

## 8. How I got 44 agents and 440 skills
I brought them in a zip file, `agents-and-skills-44`.
29 were my same old drafts. 15 were new, for clinics, shops, property and other businesses.
Each agent has 10 skills, so 44 agents have 440 skills.
I told Claude not to change any of them. The first 5 were removed.

## 9. All 44 never run together
A clinic agent has no work in a homestay.
So simple rules pick the team, and no AI is needed for that.
A quick homestay run uses up to 13 agents.

## 10. Biggest lesson: the New Year run
The posts passed every check, but no post said "New Year".
So I asked for a check that fails a post if it ignores the goal.
Claude wrote it in code. Now all three of those posts fail.

## 11. Only true facts
Agents can use a fact only after the owner confirms it.
Code also checks prices, discounts and deadlines.
One draft made up "book by 30 January". Now code catches that.

## 12. Real photos only
First I allowed AI pictures for backgrounds. Later I removed them.
Guests should see the real room.
Code puts the text on the photo, so the AI cannot spell a price wrong.

## 13. Reels
First I wanted only scripts. Then I asked for a real video.
4 to 8 photos become a 15 to 30 second reel.
Claude made it work in the browser, so it is free. It has no sound yet.

## 14. No auto posting
The app never posts by itself.
A wrong draft is easy to fix. A wrong public post is not.
The owner downloads it and posts it.

## 15. What I cut
The AI that picked the team, because rules can do it.
The second critic round, to save AI calls. Claude chose these two cuts.
I also left out AI pictures, flyers and daily limits.
I have not cut any of the 44 agents yet.

## 16. Open source
I put the code on GitHub, free for anyone to use.
At first I gave credit to Sabhaa, the project that inspired it.
Later I removed that line, because I wanted it to be my own project.

## 17. What is not proved
Only 13 of the 44 agents have worked with real AI.
I don't know yet if 44 agents are better than 5, or better than one good prompt.
I should have tested that before adding more agents.

## 18. What I will do next
Run the same goals with 44 agents, 5 agents and one prompt.
Use the same AI model for all, so it is fair.
Keep the agents that help. Remove the rest.
