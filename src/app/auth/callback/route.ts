import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/env";
import { sanitizeInternalNextPath } from "@/lib/domain/admin-auth";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextPath = sanitizeInternalNextPath(searchParams.get("next"));

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/admin/login`);
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && isAdminEmail(user.email)) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }
      await supabase.auth.signOut();
    }
    return NextResponse.redirect(`${origin}/admin/lupa-sandi?expired=1`);
  }

  if (tokenHash && type === "recovery") {
    const { error } = await supabase.auth.verifyOtp({
      type: "recovery",
      token_hash: tokenHash,
    });
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && isAdminEmail(user.email)) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }
      await supabase.auth.signOut();
    }
    return NextResponse.redirect(`${origin}/admin/lupa-sandi?expired=1`);
  }

  return NextResponse.redirect(`${origin}/admin/login`);
}
