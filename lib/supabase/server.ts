import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

/** Acts as the signed-in user. Row Level Security applies. */
export async function userClient() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/** Bypasses Row Level Security. Use only after checking access with userClient(). */
export function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const getUserId = cache(async () => {
  const { data } = await (await userClient()).auth.getClaims();
  return data?.claims.sub ?? null;
});

export type BrandRow = {
  workspace_id: string; industry_slug: string; name: string; location: string; facts: string; contact: string; voice: string; profile: unknown;
};

/** The signed-in user's brand, or null before set-up. Sends signed-out visitors to login. */
export const requireBrand = cache(async (): Promise<BrandRow | null> => {
  if (!(await getUserId())) redirect("/login");
  const { data, error } = await (await userClient()).from("brands").select("*").order("updated_at").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
});
