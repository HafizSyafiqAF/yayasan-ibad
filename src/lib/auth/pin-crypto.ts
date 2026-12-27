import crypto from "node:crypto";

const SCRYPT_KEYLEN = 32;
const PIN_TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

// shortcut: in-memory rate limit store per Node instance; upgrade to Redis/Supabase table if multi-region traffic grows
const attemptStore = new Map<string, { count: number; resetAt: number }>();

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const actual = crypto.scryptSync(pin, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signFamilyToken(
  pinVersion: string,
  secret: string,
  nowMs = Date.now()
): string {
  const exp = nowMs + PIN_TOKEN_MAX_AGE_MS;
  const payload = `${pinVersion}.${exp}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyFamilyToken(
  token: string | undefined,
  expectedPinVersion: string,
  secret: string,
  nowMs = Date.now()
): boolean {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [version, expStr, providedSig] = parts;
  if (version !== expectedPinVersion) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= nowMs) return false;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${version}.${expStr}`)
    .digest("base64url");

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function checkPinRateLimit(
  key: string,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const rec = attemptStore.get(key);
  if (!rec || rec.resetAt <= nowMs) {
    attemptStore.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (rec.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((rec.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordPinFailure(key: string, nowMs = Date.now()): void {
  const rec = attemptStore.get(key);
  if (!rec || rec.resetAt <= nowMs) {
    attemptStore.set(key, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function resetPinRateLimit(key: string): void {
  attemptStore.delete(key);
}
