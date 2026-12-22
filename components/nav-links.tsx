"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [["/home", "Dashboard"], ["/campaigns", "Campaigns"], ["/media", "Media Corner"], ["/calendar", "Calendar"], ["/business", "Business"], ["/library", "Agents"]] as const;

export function NavLinks() {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);
  const here = (href: string) => path === href || path.startsWith(`${href}/`) || (href === "/campaigns" && path.startsWith("/runs/"));
  const list = (cls: string) => LINKS.map(([href, text]) => (
    <Link key={href} href={href} aria-current={here(href) ? "page" : undefined} className={`flex min-h-11 items-center ${cls} ${here(href) ? "font-medium text-green" : "hover:text-green"}`}>{text}</Link>
  ));
  return (
    <>
      <nav aria-label="Main" className="small hidden items-center gap-6 lg:flex">{list("")}</nav>
      <details ref={menu} className="relative lg:hidden" onKeyDown={(e) => { if (e.key === "Escape" && menu.current) menu.current.open = false; }}>
        <summary className="btn list-none [&::-webkit-details-marker]:hidden">Menu</summary>
        <nav aria-label="Main" className="arrive absolute right-0 z-30 mt-2 w-60 rounded-xl border border-line bg-surface p-2 shadow-[0_12px_32px_rgb(32_35_31/0.12)]">{list("rounded-lg px-3")}</nav>
      </details>
    </>
  );
}
