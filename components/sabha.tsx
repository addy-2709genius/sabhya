import { seats } from "@/lib/seats";

export type SeatState = "idle" | "waiting" | "working" | "done" | "stopped";

/** The assembly: one seat for each agent. Decorative, because the same facts are always written next to it. */
export function Sabha({ people, className = "", children }: { people: { name: string; state: SeatState }[]; className?: string; children?: React.ReactNode }) {
  const at = seats(people.length);
  return (
    <div className={`relative ${className}`}>
      <svg viewBox="-1.08 -1.08 2.16 1.16" className="block w-full" aria-hidden>
        {people.map((p, i) => (
          <circle
            key={p.name} cx={at[i].x} cy={at[i].y} r={p.state === "working" ? 0.066 : p.state === "idle" ? 0.03 : 0.05} strokeWidth={0.008}
            className={`transition-all duration-500 ease-calm ${p.state === "done" || p.state === "working" ? "fill-green stroke-green" : p.state === "stopped" ? "fill-alert stroke-alert" : p.state === "waiting" ? "fill-surface stroke-green" : "fill-edge stroke-none"} ${p.state === "working" ? "working-dot" : ""}`}
          >
            <title>{p.name}</title>
          </circle>
        ))}
      </svg>
      {children && <div className="absolute inset-x-[29%] bottom-0 text-center">{children}</div>}
    </div>
  );
}
