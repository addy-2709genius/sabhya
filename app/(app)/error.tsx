"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <h1>This page did not load</h1>
      <p className="mt-3 text-muted">The database could not be reached. Anything already saved is safe.</p>
      <button className="btn btn-main mt-6" onClick={reset}>Try again</button>
    </main>
  );
}
