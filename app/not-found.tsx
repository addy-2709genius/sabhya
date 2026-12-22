import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 sm:px-6">
      <h1>Page not found</h1>
      <p className="mt-3 text-muted">It may have been removed, or it belongs to another account.</p>
      <Link href="/home" className="btn mt-6">Go to home</Link>
    </main>
  );
}
