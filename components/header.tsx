import Link from "next/link";
import { signOut } from "@/app/actions";

export function Header({ business }: { business?: string }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <Link href="/home" className="flex min-h-11 items-center text-lg font-semibold tracking-tight">Sabhya</Link>
        <nav aria-label="Main" className="flex min-w-0 items-center gap-3 text-sm sm:gap-4 sm:text-[0.9375rem]">
          {business && <Link href="/library" className="link flex min-h-11 items-center">Agents</Link>}
          {business && <Link href="/calendar" className="link flex min-h-11 items-center">Calendar</Link>}
          {business && (
            <Link href="/setup" className="link flex min-h-11 min-w-0 items-center" title="Edit business details">
              <span className="max-w-[4.5rem] truncate sm:max-w-xs">{business}</span>
            </Link>
          )}
          <form action={signOut}><button className="link min-h-11 whitespace-nowrap">Sign out</button></form>
        </nav>
      </div>
    </header>
  );
}
