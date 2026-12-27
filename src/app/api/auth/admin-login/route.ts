import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { AdminIdentifierLoginSchema } from "@/lib/domain/admin-auth";
import { resolveAdminEmailForLogin } from "@/lib/auth/admin-usernames";
import {
  consumeAuthRateLimit,
  resetAuthRateLimit,
} from "@/lib/auth/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, private" };
const GENERIC_AUTH_ERROR = "Username/email atau kata sandi tidak sesuai.";

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Asal permintaan tidak diizinkan." },
      { status: 403, headers: NO_STORE }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Konfigurasi database Supabase belum disiapkan." },
      { status: 503, headers: NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  const parsed = AdminIdentifierLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data login tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  const rate = await consumeAuthRateLimit("admin-login", request);
  if (!rate.allowed) {
    const minutes = Math.ceil(rate.retryAfterSec / 60);
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${minutes} menit.`,
      },
      {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const resolvedEmail = await resolveAdminEmailForLogin(parsed.data.identifier);
  if (!resolvedEmail) {
    // Uniform 401 prevents probing valid usernames or hidden Gmail addresses
    return NextResponse.json(
      { error: GENERIC_AUTH_ERROR },
      { status: 401, headers: NO_STORE }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password: parsed.data.password,
  });

  if (error || !data.user || !isAdminEmail(data.user.email)) {
    if (data?.user) {
      await supabase.auth.signOut();
    }
    return NextResponse.json(
      { error: GENERIC_AUTH_ERROR },
      { status: 401, headers: NO_STORE }
    );
  }

  await resetAuthRateLimit("admin-login", request);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
