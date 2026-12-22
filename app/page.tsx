import Link from "next/link";
import { supabaseReady } from "@/lib/env";
import { getUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const steps = [
  ["Say what you want", "Type a goal such as “Plan Diwali week for my homestay”, and choose the days you want to post."],
  ["Watch the work", "A coordinator picks the agents for your goal and says why. You see each one start, wait and finish."],
  ["Step in", "Pause, leave a comment or change direction while they work."],
  ["Read the drafts", "You get captions and reel scripts, with any claim your business details do not support marked for you."],
];

export default async function Landing() {
  const signedIn = supabaseReady() && Boolean(await getUserId());
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <span className="text-lg font-semibold tracking-tight">Sabhya</span>
        <Link href={signedIn ? "/home" : "/login"} className="link flex min-h-11 items-center">{signedIn ? "Open Sabhya" : "Sign in"}</Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <section className="max-w-2xl py-14 sm:py-24">
          <h1 className="text-4xl sm:text-5xl">Plan a week of marketing for your homestay, and watch it being made</h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Sabhya gives your goal to a small team of AI agents. They research, plan, write and check each other’s work in front of you.
          </p>
          <Link href={signedIn ? "/home" : "/login?mode=signup"} className="btn btn-main mt-8">{signedIn ? "Set a goal" : "Create an account"}</Link>
        </section>

        <section aria-labelledby="how" className="border-t border-line py-12 sm:grid sm:grid-cols-[14rem_1fr]">
          <h2 id="how">How it works</h2>
          <ol className="mt-6 space-y-6 sm:mt-0">
            {steps.map(([title, text]) => (
              <li key={title} className="max-w-xl"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-muted">{text}</p></li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="limits" className="border-t border-line py-12 sm:grid sm:grid-cols-[14rem_1fr]">
          <h2 id="limits">What it does not do</h2>
          <ul className="mt-6 max-w-xl space-y-3 text-muted sm:mt-0">
            <li>It does not publish to social media. You copy the drafts and post them yourself.</li>
            <li>Reels are scripts and storyboards, not finished videos.</li>
            <li>Agents do not search the web. They work from what you tell them.</li>
            <li>Only hospitality is ready. Fintech and retail are not built yet.</li>
          </ul>
        </section>
      </main>
    </>
  );
}
