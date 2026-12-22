import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { userClient } from "@/lib/supabase/server";

/** Where links in Supabase emails land. Works with the standard email (`code`) and with a `token_hash` template. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const auth = (await userClient()).auth;
  const code = q.get("code");
  const hash = q.get("token_hash");
  const { error } = code
    ? await auth.exchangeCodeForSession(code)
    : hash
      ? await auth.verifyOtp({ token_hash: hash, type: (q.get("type") ?? "email") as EmailOtpType })
      : { error: new Error("no code") };
  redirect(error ? "/login?link=expired" : safeNext(q.get("next")));
}
