import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import {
  checkPinRateLimit,
  recordPinFailure,
  resetPinRateLimit,
} from "@/lib/auth/pin-crypto";

const LoginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
});

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Asal permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Konfigurasi database Supabase belum disiapkan." },
      { status: 503 }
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
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 400 }
    );
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data login tidak valid." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: "Email atau kata sandi tidak sesuai." },
      { status: 401 }
    );
  }

  if (!isAdminEmail(data.user.email)) {
    await supabase.auth.signOut();
    recordPinFailure(clientKey);
    return NextResponse.json(
      { error: "Akun ini tidak terdaftar sebagai pengurus (Bendahara/Ketua)." },
      { status: 403 }
    );
  }

  resetPinRateLimit(clientKey);
  return NextResponse.json({ ok: true, email: data.user.email });
}
