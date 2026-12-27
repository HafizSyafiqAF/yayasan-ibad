import "server-only";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import {
  hashPin,
  signFamilyToken,
  verifyFamilyToken,
  verifyPin,
} from "./pin-crypto";

export const FAMILY_COOKIE_NAME = "ibad_family_session";
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function getSessionSecret(): string {
  const secret = process.env.FAMILY_SESSION_SECRET;
  if (!secret || secret.length < 32 || secret.includes("replace-with")) {
    throw new Error(
      "FAMILY_SESSION_SECRET belum diatur (minimal 32 karakter acak)."
    );
  }
  return secret;
}

export async function getFamilyPinConfig(): Promise<{
  pinHash: string;
  pinVersion: string;
}> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("app_settings")
    .select("key, value")
    .in("key", ["family_pin_hash", "family_pin_version"]);

  if (error) {
    throw new Error(`Gagal membaca pengaturan PIN: ${error.message}`);
  }

  const map = new Map((data ?? []).map((row) => [row.key, row.value]));
  let pinHash = map.get("family_pin_hash");
  const pinVersion = map.get("family_pin_version") ?? "1";

  if (!pinHash) {
    const initialPin = (process.env.INITIAL_FAMILY_PIN ?? "").trim();
    if (!/^\d{6}$/.test(initialPin)) {
      throw new Error(
        "PIN Keluarga belum diatur di database maupun INITIAL_FAMILY_PIN (harus 6 digit angka)."
      );
    }
    pinHash = hashPin(initialPin);
    await admin.from("app_settings").upsert(
      [
        { key: "family_pin_hash", value: pinHash },
        { key: "family_pin_version", value: pinVersion },
      ],
      { onConflict: "key" }
    );
  }

  return { pinHash, pinVersion };
}

export async function verifyAndSetFamilySession(pin: string): Promise<boolean> {
  const { pinHash, pinVersion } = await getFamilyPinConfig();
  if (!verifyPin(pin, pinHash)) {
    return false;
  }

  const secret = getSessionSecret();
  const token = signFamilyToken(pinVersion, secret);
  const cookieStore = await cookies();

  cookieStore.set(FAMILY_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });

  return true;
}

export async function hasValidFamilySession(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const cookieStore = await cookies();
  const token = cookieStore.get(FAMILY_COOKIE_NAME)?.value;
  if (!token) return false;

  try {
    const secret = getSessionSecret();
    const { pinVersion } = await getFamilyPinConfig();
    return verifyFamilyToken(token, pinVersion, secret);
  } catch {
    return false;
  }
}

export async function clearFamilySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(FAMILY_COOKIE_NAME);
}
