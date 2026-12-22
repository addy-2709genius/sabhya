import { Header } from "@/components/header";
import { supabaseReady } from "@/lib/env";
import { requireBrand } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!supabaseReady()) redirect("/login");
  return (
    <>
      <Header business={(await requireBrand())?.name} />
      {children}
    </>
  );
}
