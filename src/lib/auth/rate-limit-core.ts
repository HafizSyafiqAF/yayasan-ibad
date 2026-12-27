import crypto from "node:crypto";
import {
  checkPinRateLimit,
  recordPinFailure,
  resetPinRateLimit,
} from "./pin-crypto";

export type AuthRateLimitScope = "pin" | "admin-login" | "admin-reset";

export const AUTH_RATE_LIMIT_MAX_ATTEMPTS = 5;
export const AUTH_RATE_LIMIT_WINDOW_SEC = 15 * 60; // 15 minutes

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimitRecord {
  attempts: number;
  resetAtMs: number;
}

export interface PersistentRateLimitBackend {
  consumeAttempt(
    keyHash: string,
    windowSeconds: number
  ): Promise<RateLimitRecord | null>;
  resetKey(keyHash: string): Promise<void>;
}

export interface RateLimitOptions {
  pepper?: string;
  nowMs?: number;
  maxAttempts?: number;
  windowSeconds?: number;
}

/**
 * Extracts client IP preferring Vercel's non-spoofable edge header first,
 * then standard proxy headers, bounded in length.
 */
export function extractClientIp(headers: Pick<Headers, "get">): string {
  const vercelFwd = headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const first = vercelFwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 128).toLowerCase();
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 128).toLowerCase();

  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 128).toLowerCase();
  }

  return "unknown";
}

export function hashRateLimitKey(
  scope: AuthRateLimitScope,
  ip: string,
  pepper = ""
): string {
  return crypto
    .createHash("sha256")
    .update(`${pepper}|${scope}|${ip}`)
    .digest("hex");
}

export function evaluateRateLimitRecord(
  record: RateLimitRecord,
  nowMs = Date.now(),
  maxAttempts = AUTH_RATE_LIMIT_MAX_ATTEMPTS
): RateLimitResult {
  if (record.resetAtMs <= nowMs || record.attempts <= maxAttempts) {
    return { allowed: true, retryAfterSec: 0 };
  }
  return {
    allowed: false,
    retryAfterSec: Math.max(1, Math.ceil((record.resetAtMs - nowMs) / 1000)),
  };
}

function consumeInMemoryFallback(
  fallbackKey: string,
  nowMs: number
): RateLimitResult {
  const current = checkPinRateLimit(fallbackKey, nowMs);
  if (!current.allowed) {
    return current;
  }
  recordPinFailure(fallbackKey, nowMs);
  return { allowed: true, retryAfterSec: 0 };
}

export async function consumeRateLimitWithFallback(
  scope: AuthRateLimitScope,
  ip: string,
  backend: PersistentRateLimitBackend | null,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const nowMs = options.nowMs ?? Date.now();
  const maxAttempts = options.maxAttempts ?? AUTH_RATE_LIMIT_MAX_ATTEMPTS;
  const windowSeconds = options.windowSeconds ?? AUTH_RATE_LIMIT_WINDOW_SEC;
  const fallbackKey = `${scope}:${ip}`;

  if (backend) {
    try {
      const keyHash = hashRateLimitKey(scope, ip, options.pepper ?? "");
      const rec = await backend.consumeAttempt(keyHash, windowSeconds);
      if (rec) {
        return evaluateRateLimitRecord(rec, nowMs, maxAttempts);
      }
    } catch {
      // Fall through cleanly to in-memory store if DB table is not migrated yet or unreachable
    }
  }

  return consumeInMemoryFallback(fallbackKey, nowMs);
}

export async function resetRateLimitWithFallback(
  scope: AuthRateLimitScope,
  ip: string,
  backend: PersistentRateLimitBackend | null,
  options: Pick<RateLimitOptions, "pepper"> = {}
): Promise<void> {
  resetPinRateLimit(`${scope}:${ip}`);

  if (!backend) return;
  try {
    const keyHash = hashRateLimitKey(scope, ip, options.pepper ?? "");
    await backend.resetKey(keyHash);
  } catch {
    // Non-fatal: never block a valid login if rate-limit cleanup fails
  }
}
