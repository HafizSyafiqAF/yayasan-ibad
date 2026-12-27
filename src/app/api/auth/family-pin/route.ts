import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { verifyAndSetFamilySession } from "@/lib/auth/family-session";
import {
  consumeAuthRateLimit,
  resetAuthRateLimit,
} from "@/lib/auth/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, private" };

const PinSchema = z.object({
  pin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "PIN harus terdiri dari 6 digit angka."),
});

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

  const parsed = PinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "PIN harus 6 digit angka." },
      { status: 400, headers: NO_STORE }
    );
  }

  const rate = await consumeAuthRateLimit("pin", request);
  if (!rate.allowed) {
    const minutes = Math.ceil(rate.retryAfterSec / 60);
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan PIN gagal. Coba lagi dalam ${minutes} menit.`,
      },
      {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const valid = await verifyAndSetFamilySession(parsed.data.pin);
    if (!valid) {
      return NextResponse.json(
        { error: "PIN Keluarga tidak sesuai. Silakan periksa kembali." },
        { status: 401, headers: NO_STORE }
      );
    }

    await resetAuthRateLimit("pin", request);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server. Silakan coba lagi beberapa saat." },
      { status: 500, headers: NO_STORE }
    );
  }
}
