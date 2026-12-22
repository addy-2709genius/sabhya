"use client";

import { useEffect, useState } from "react";
import { Sabha } from "./sabha";

type Person = { name: string; job: string };

/** Seats the whole council once, in working order. After that, pointing at a seat names the agent. */
export function SabhaIntro({ people, className }: { people: Person[]; className?: string }) {
  const [seated, setSeated] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setInterval(() => setSeated((n) => (calm ? people.length : Math.min(n + 1, people.length))), calm ? 0 : 110);
    const stop = setTimeout(() => clearInterval(t), 110 * (people.length + 3));
    return () => {
      clearInterval(t);
      clearTimeout(stop);
    };
  }, [people.length]);
  const all = seated >= people.length;
  const now = people[picked ?? Math.min(seated, people.length - 1)];
  return (
    <Sabha
      below className={className} onSeat={all ? setPicked : undefined}
      people={people.map((p, i) => ({ name: p.name, state: i === (picked ?? seated) ? "working" : i < seated ? "done" : "idle" }))}
    >
      <p className="font-heading text-2xl leading-tight sm:text-3xl">{all && picked === null ? "The council is seated" : now.name}</p>
      <p className="mx-auto mt-1 line-clamp-2 min-h-[2.6em] max-w-80 leading-snug text-muted">{all && picked === null ? "Point at a seat, or tap it, to see who sits there." : now.job}</p>
    </Sabha>
  );
}
