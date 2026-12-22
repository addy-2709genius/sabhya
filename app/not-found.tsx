import Link from "next/link";

import { Page, PageHead } from "@/components/ui";

export default function NotFound() {
  return (
    <Page width="max-w-xl">
      <PageHead title="Page not found">It may have been removed, or it belongs to another account.</PageHead>
      <Link href="/home" className="btn mt-6">Go to home</Link>
    </Page>
  );
}
