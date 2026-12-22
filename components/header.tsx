import Link from "next/link";
import { signOut } from "@/app/actions";
import { NavLinks } from "./nav-links";

export function Header({ business }: { business?: string }) {
  return (
    <header className="border-b border-line">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-40 focus:m-2 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to the page</a>
      <div className="mx-auto flex max-w-[88rem] items-center gap-4 px-4 py-2 sm:px-6 lg:gap-8">
        <Link href="/home" className="mr-auto flex min-h-11 min-w-0 items-baseline gap-3 self-center lg:mr-0">
          <span className="self-center font-heading text-2xl">Sabhya</span>
          {business && <span className="small max-w-40 self-center truncate text-muted max-sm:hidden">{business}</span>}
        </Link>
        {business && <NavLinks />}
        <form action={signOut} className="lg:ml-auto"><button className="link small min-h-11 whitespace-nowrap">Log out</button></form>
      </div>
    </header>
  );
}
