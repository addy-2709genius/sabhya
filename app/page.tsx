import Image from "next/image";
import Link from "next/link";
import file from "@/agents-and-skills-44/agents.json";
import { SabhaIntro } from "@/components/sabha-intro";
import { STAGES } from "@/lib/agent-file";
import { supabaseReady } from "@/lib/env";
import { EXAMPLES, GITHUB, INDUSTRIES, QUESTIONS, STAGE_WORDS, STEPS } from "@/lib/landing";
import { getUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type FileAgent = { id: string; name: string; job: string; stage: keyof typeof STAGE_WORDS };
const agents = (Array.isArray(file) ? file : (file as { agents: unknown }).agents) as FileAgent[];
const inOrder = STAGES.flatMap((s) => agents.filter((a) => a.stage === s));

export default async function Landing() {
  const signedIn = supabaseReady() && Boolean(await getUserId());
  const start = signedIn ? "/home" : "/login?mode=signup";
  const wide = "mx-auto max-w-6xl px-4 sm:px-6";
  return (
    <>
      <header className={`${wide} flex items-center gap-6 py-3`}>
        <Link href="/" className="mr-auto flex min-h-11 items-center font-heading text-2xl">Sabhya</Link>
        <nav aria-label="Page" className="small flex items-center gap-6">
          <a href="#how" className="link min-h-11 content-center max-sm:hidden">How it works</a>
          <a href="#agents" className="link min-h-11 content-center max-sm:hidden">Agents</a>
          <a href={GITHUB} className="link min-h-11 content-center max-sm:hidden">GitHub</a>
          <Link href={signedIn ? "/home" : "/login"} className="link min-h-11 content-center">{signedIn ? "Open Sabhya" : "Log in"}</Link>
        </nav>
      </header>

      <main id="main">
        <section className={`${wide} pt-10 text-center sm:pt-16`}>
          <h1 className="mx-auto max-w-4xl text-[clamp(2.375rem,1.4rem+4vw,4.25rem)] leading-[1.06]">A council of agents plans your marketing. You decide what goes out.</h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted">Sabhya turns your own facts and photos into posts, carousels and short reels for a small business, and shows you every step.</p>
          <Link href={start} className="btn btn-main mt-8 min-h-12 px-7 text-lg">Create your Sabha</Link>
          <SabhaIntro className="mx-auto mt-12 max-w-4xl" people={inOrder.map(({ name, job }) => ({ name, job }))} />
        </section>

        <section aria-labelledby="how" className="mt-20 border-y border-line bg-surface py-16 sm:py-24">
          <div className={wide}>
            <h2 id="how" className="scroll-mt-8 text-4xl">How it works</h2>
            <ol className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="border-t border-green pt-4">
                  <p aria-hidden className="font-heading text-2xl text-green">{i + 1}</p>
                  <h3 className="mt-3 text-lg">{title}</h3>
                  <p className="mt-2 text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="look" className={`${wide} py-16 sm:py-24`}>
          <h2 id="look" className="max-w-2xl text-4xl">Nothing happens behind a closed door</h2>
          <p className="mt-4 max-w-2xl text-lg text-muted">You can see who is working, what each agent said, which AI it used and what it drafted for you.</p>
          <figure className="mt-10">
            <Image src="/shots/campaign.png" alt="A finished campaign in Sabhya, with the agents on the left, their conversation in the middle and the first draft on the right" width={1440} height={900} className="h-auto w-full rounded-xl border border-line" />
            <figcaption className="small mt-3 text-muted">A real campaign, run with real AI. The homestay is made up, and drawings stand in for its photos.</figcaption>
          </figure>
        </section>

        <section aria-labelledby="agents" className="border-y border-line bg-surface py-16 sm:py-24">
          <div className={wide}>
            <h2 id="agents" className="scroll-mt-8 text-4xl">Meet the agents</h2>
            <p className="mt-4 max-w-2xl text-lg text-muted">There are {agents.length}, each with ten skills. A quick campaign calls about a dozen of them, chosen for your industry and the posts you want.</p>
            <div className="mt-10 divide-y divide-line border-y border-line">
              {STAGES.map((s) => {
                const [name, text] = STAGE_WORDS[s as keyof typeof STAGE_WORDS];
                const team = agents.filter((a) => a.stage === s);
                return (
                  <details key={s} open={s === "discover"} className="group">
                    <summary className="flex min-h-16 list-none flex-wrap items-baseline gap-x-6 gap-y-1 py-5 [&::-webkit-details-marker]:hidden">
                      <span className="w-28 font-heading text-2xl">{name}</span>
                      <span className="min-w-0 flex-1 text-muted max-sm:basis-full">{text}</span>
                      <span className="small link">{team.length} agents<span className="sr-only">, show or hide</span></span>
                    </summary>
                    <ul className="grid gap-x-10 gap-y-5 pb-8 sm:grid-cols-2 lg:grid-cols-3">
                      {team.map((a) => <li key={a.id}><h3>{a.name}</h3><p className="small text-muted">{a.job}</p></li>)}
                    </ul>
                  </details>
                );
              })}
            </div>
          </div>
        </section>

        <section aria-labelledby="examples" className={`${wide} py-16 sm:py-24`}>
          <h2 id="examples" className="text-4xl">Example posts</h2>
          <p className="mt-4 max-w-2xl text-lg text-muted">Sabhya’s own layouts made these. We wrote the words for this page, the businesses are made up, and drawings stand in for photos.</p>
          <ul className="mt-10 grid gap-8 md:grid-cols-3">
            {EXAMPLES.map((e) => (
              <li key={e.business} className="card">
                <Image src={e.image} alt={`Example design. It says: ${e.hook}`} width={1080} height={1350} sizes="(min-width: 768px) 33vw, 100vw" className="h-auto w-full rounded-lg" />
                <h3 className="small mt-4 font-normal text-muted">Example for {e.business}</h3>
                <p className="mt-2">{e.caption}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="industries" className="border-t border-line py-16 sm:py-24">
          <div className={`${wide} lg:grid lg:grid-cols-[1fr_2fr] lg:gap-16`}>
            <div>
              <h2 id="industries" className="text-4xl">Made for small businesses</h2>
              <p className="mt-4 text-muted">Sabhya asks different questions, and calls different guides, for each kind of business.</p>
            </div>
            <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:mt-0">
              {INDUSTRIES.map(([name, text]) => <div key={name} className="border-t border-line pt-3"><dt className="font-semibold">{name}</dt><dd className="small text-muted">{text}</dd></div>)}
            </dl>
          </div>
        </section>

        <section aria-labelledby="open" className="bg-green py-16 text-white sm:py-24">
          <div className={`${wide} lg:grid lg:grid-cols-[2fr_1fr] lg:items-end lg:gap-16`}>
            <div>
              <h2 id="open" className="text-4xl">Open source, so you can check it</h2>
              <p className="mt-4 max-w-2xl text-lg">Read the instructions given to every agent, run Sabhya with your own free keys, or change it for your trade. The licence is MIT. It is inspired by <a className="link" href="https://github.com/AnuragSinghParihar/sabhaa">Sabhaa by Anurag Singh Parihar</a>.</p>
            </div>
            <a href={GITHUB} className="btn mt-8 border-white bg-white text-green hover:text-ink lg:mt-0 lg:justify-self-end">See the code on GitHub</a>
          </div>
        </section>

        <section aria-labelledby="questions" className={`${wide} py-16 sm:py-24 lg:grid lg:grid-cols-[1fr_2fr] lg:gap-16`}>
          <h2 id="questions" className="text-4xl">Common questions</h2>
          <div className="mt-8 divide-y divide-line border-y border-line lg:mt-0">
            {QUESTIONS.map(([q, a]) => (
              <details key={q}>
                <summary className="min-h-14 content-center py-3 text-lg font-medium">{q}</summary>
                <p className="max-w-prose pb-5 text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className={`${wide} small flex flex-wrap items-center gap-x-8 gap-y-2 py-8 text-muted`}>
          <p className="mr-auto">Sabhya. Built with Claude Code from 22 December 2026.</p>
          <Link href={start} className="link min-h-11 content-center">Create your Sabha</Link>
          <a href={GITHUB} className="link min-h-11 content-center">GitHub</a>
          <a href={`${GITHUB}/blob/main/LICENSE`} className="link min-h-11 content-center">MIT licence</a>
        </div>
      </footer>
    </>
  );
}
