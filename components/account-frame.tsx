import Link from "next/link";

/** The quiet page used before someone has a Sabha. */
export function AccountFrame({ title, intro, children, wide }: { title: string; intro?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <main id="main" className={`mx-auto px-4 py-10 sm:py-20 ${wide ? "max-w-xl" : "max-w-sm"}`}>
      <Link href="/" className="inline-flex min-h-11 items-center font-heading text-2xl">Sabhya</Link>
      <h1 className="mt-8">{title}</h1>
      {intro && <p className="mt-3 text-muted">{intro}</p>}
      {children}
    </main>
  );
}
