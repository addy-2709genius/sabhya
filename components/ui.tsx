import Link from "next/link";

/** The page frame. Every signed-in page uses it, so margins and widths stay the same. */
export function Page({ children, width = "max-w-5xl" }: { children: React.ReactNode; width?: string }) {
  return <main id="main" className={`mx-auto ${width} px-4 pb-20 pt-8 sm:px-6 sm:pt-12`}>{children}</main>;
}

export function PageHead({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="break-words">{title}</h1>
        {children && <p className="mt-3 text-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}

/** What a screen shows when there is nothing yet: what goes here, and how to start. */
export function Empty({ title, children, href, action }: { title: string; children: React.ReactNode; href?: string; action?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-edge px-6 py-10 text-center">
      <h2 className="text-xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>
      {href && <Link href={href} className="btn mt-5">{action}</Link>}
    </div>
  );
}

export function Notice({ tone = "plain", children }: { tone?: "plain" | "alert"; children: React.ReactNode }) {
  return <div role={tone === "alert" ? "alert" : "status"} className={`small rounded-lg px-4 py-3 ${tone === "alert" ? "border border-alert/40 text-alert" : "bg-green-soft"}`}>{children}</div>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-sand">
      <div className="h-full rounded-full bg-green transition-[width] duration-500 ease-calm" style={{ width: `${value}%` }} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <Page>
      <p role="status" className="sr-only">Loading</p>
      <div aria-hidden>
        <div className="skeleton h-10 w-72 max-w-full" />
        <div className="skeleton mt-4 h-5 w-96 max-w-full" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-36" />)}</div>
      </div>
    </Page>
  );
}
