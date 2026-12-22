"use client";

import { Page, PageHead } from "@/components/ui";

export default function AppError({ retry }: { error: Error; retry: () => void }) {
  return (
    <Page width="max-w-xl">
      <PageHead title="This page did not load">The database could not be reached. Anything already saved is safe.</PageHead>
      <button className="btn btn-main mt-6" onClick={() => retry()}>Try again</button>
    </Page>
  );
}
