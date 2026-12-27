import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { AdminIdentifierLoginSchema } from "@/lib/domain/admin-auth";
import { resolveAdminEmailForLogin } from "@/lib/auth/admin-usernames";
import {
  checkPinRateLimit,
  recordPinFailure,
  resetPinRateLimit,
} from "@/lib/auth/pin-crypto";

const NO_STORE = { "Cache-Control": "no-store, private" };
const GENERIC_AUTH_ERROR = "Username/email atau kata sandi tidak sesuai.";

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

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

  const clientKey = `admin-login:${getClientIp(request)}`;
  const rate = checkPinRateLimit(clientKey);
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

  const resolvedEmail = await resolveAdminEmailForLogin(parsed.data.identifier);
  if (!resolvedEmail) {
    // Uniform 401 prevents probing valid usernames or hidden Gmail addresses
    recordPinFailure(clientKey);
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
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: GENERIC_AUTH_ERROR },
      { status: 401, headers: NO_STORE }
    );
  }

  resetPinRateLimit(clientKey);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
