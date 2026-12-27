import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/env";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { AdminResetRequestSchema } from "@/lib/domain/admin-auth";
import { resolveAdminEmailForLogin } from "@/lib/auth/admin-usernames";
import { checkPinRateLimit, recordPinFailure } from "@/lib/auth/pin-crypto";

const NO_STORE = { "Cache-Control": "no-store, private" };
const UNIFORM_SUCCESS_MESSAGE =
  "Jika akun pengurus terdaftar, tautan atur ulang kata sandi telah dikirim ke alamat Gmail terkait. Periksa kotak masuk, Semua Email, atau folder Spam.";

const realtimeTransport =
  typeof globalThis.WebSocket === "undefined"
    ? (WebSocket as unknown as typeof globalThis.WebSocket)
    : undefined;

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

function getSafeSiteOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const host = (
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    ""
  ).trim();
  const proto =
    request.headers.get("x-forwarded-proto") === "http" &&
    process.env.NODE_ENV !== "production"
      ? "http"
      : process.env.NODE_ENV === "production"
        ? "https"
        : "http";
  if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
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

  const clientKey = `admin-reset:${getClientIp(request)}`;
  const rate = checkPinRateLimit(clientKey);
  if (!rate.allowed) {
    const minutes = Math.ceil(rate.retryAfterSec / 60);
    return NextResponse.json(
      {
        error: `Terlalu banyak permintaan reset kata sandi. Coba lagi dalam ${minutes} menit.`,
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

  const parsed = AdminResetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Isi username atau email pengurus.",
      },
      { status: 400, headers: NO_STORE }
    );
  }

  // Always count reset requests toward rate limit to protect email quota
  recordPinFailure(clientKey);

  try {
    const resolvedEmail = await resolveAdminEmailForLogin(
      parsed.data.identifier
    );
    if (resolvedEmail) {
      const { url, anonKey } = getSupabaseEnv();
      if (!url || !anonKey) {
        return NextResponse.json(
          { error: "Konfigurasi Supabase belum lengkap." },
          { status: 503, headers: NO_STORE }
        );
      }

      // Use implicit recovery flow so reset links work reliably even when opened
      // inside mobile Gmail/WhatsApp in-app browsers (no PKCE cookie mismatch).
      const supabase = createClient(url, anonKey, {
        ...(realtimeTransport
          ? { realtime: { transport: realtimeTransport } }
          : {}),
        auth: {
          flowType: "implicit",
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      const origin = getSafeSiteOrigin(request);
      const redirectTo = `${origin}/admin/reset-sandi`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        resolvedEmail,
        { redirectTo }
      );

      if (error) {
        const errCode = String(error.code ?? "").toLowerCase();
        const errMsg = String(error.message ?? "").toLowerCase();

        if (
          error.status === 429 ||
          errCode.includes("rate_limit") ||
          errMsg.includes("rate limit")
        ) {
          return NextResponse.json(
            {
              error:
                "Batas pengiriman email sementara dari server email tercapai. Tunggu beberapa saat lalu coba lagi.",
            },
            { status: 429, headers: NO_STORE }
          );
        }

        return NextResponse.json(
          {
            error:
              "Server email gagal mengirim tautan reset. Periksa kembali pengaturan Custom SMTP (Host, Port, App Password) di Supabase Dashboard.",
          },
          { status: 502, headers: NO_STORE }
        );
      }
    }
  } catch {
    return NextResponse.json(
      {
        error:
          "Gagal menghubungi server email pemulihan. Silakan coba lagi beberapa saat.",
      },
      { status: 502, headers: NO_STORE }
    );
  }

  return NextResponse.json(
    { ok: true, message: UNIFORM_SUCCESS_MESSAGE },
    { headers: NO_STORE }
  );
}
