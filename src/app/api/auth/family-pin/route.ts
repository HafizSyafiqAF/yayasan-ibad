import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { verifyAndSetFamilySession } from "@/lib/auth/family-session";
import {
  checkPinRateLimit,
  recordPinFailure,
  resetPinRateLimit,
} from "@/lib/auth/pin-crypto";

const PinSchema = z.object({
  pin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "PIN harus terdiri dari 6 digit angka."),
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

  const clientKey = `pin:${getClientIp(request)}`;
  const rate = checkPinRateLimit(clientKey);
  if (!rate.allowed) {
    const minutes = Math.ceil(rate.retryAfterSec / 60);
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan PIN gagal. Coba lagi dalam ${minutes} menit.`,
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

  const parsed = PinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "PIN harus 6 digit angka." },
      { status: 400 }
    );
  }

  try {
    const valid = await verifyAndSetFamilySession(parsed.data.pin);
    if (!valid) {
      recordPinFailure(clientKey);
      return NextResponse.json(
        { error: "PIN Keluarga tidak sesuai. Silakan periksa kembali." },
        { status: 401 }
      );
    }

    resetPinRateLimit(clientKey);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan pada server.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
