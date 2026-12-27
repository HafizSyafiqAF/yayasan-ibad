import assert from "node:assert/strict";
import {
  consumeRateLimitWithFallback,
  evaluateRateLimitRecord,
  extractClientIp,
  hashRateLimitKey,
  resetRateLimitWithFallback,
  type PersistentRateLimitBackend,
} from "./rate-limit-core";

function makeHeaders(map: Record<string, string>): Pick<Headers, "get"> {
  const lower = new Map(
    Object.entries(map).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null;
    },
  };
}

async function runTests() {
  // 1. IP extraction prefers Vercel non-spoofable header over x-forwarded-for
  assert.equal(
    extractClientIp(
      makeHeaders({
        "x-forwarded-for": "1.1.1.1, 2.2.2.2",
        "x-real-ip": "3.3.3.3",
        "x-vercel-forwarded-for": "4.4.4.4, 5.5.5.5",
      })
    ),
    "4.4.4.4"
  );
  assert.equal(
    extractClientIp(
      makeHeaders({
        "x-forwarded-for": "1.1.1.1",
        "x-real-ip": "3.3.3.3",
      })
    ),
    "3.3.3.3"
  );
  assert.equal(
    extractClientIp(makeHeaders({ "x-forwarded-for": " 10.0.0.5 , 10.0.0.6 " })),
    "10.0.0.5"
  );
  assert.equal(extractClientIp(makeHeaders({})), "unknown");

  // 2. Key hash is fixed-length, deterministic, and isolated per scope & pepper
  const pinHash = hashRateLimitKey("pin", "1.2.3.4", "secret-pepper");
  const adminHash = hashRateLimitKey("admin-login", "1.2.3.4", "secret-pepper");
  const otherPepper = hashRateLimitKey("pin", "1.2.3.4", "other-pepper");
  assert.equal(pinHash.length, 64);
  assert.notEqual(pinHash, adminHash);
  assert.notEqual(pinHash, otherPepper);

  // 3. Record evaluation boundary (5 allowed, 6th blocked until resetAtMs)
  const now = 1_750_000_000_000;
  assert.deepEqual(
    evaluateRateLimitRecord({ attempts: 5, resetAtMs: now + 60_000 }, now),
    { allowed: true, retryAfterSec: 0 }
  );
  assert.deepEqual(
    evaluateRateLimitRecord({ attempts: 6, resetAtMs: now + 61_200 }, now),
    { allowed: false, retryAfterSec: 62 }
  );
  assert.deepEqual(
    evaluateRateLimitRecord({ attempts: 9, resetAtMs: now - 1 }, now),
    { allowed: true, retryAfterSec: 0 }
  );

  // 4. Persistent backend simulation (5 attempts allowed, 6th blocked, reset clears)
  const fakeDb = new Map<string, { attempts: number; resetAtMs: number }>();
  let clock = now;
  const mockBackend: PersistentRateLimitBackend = {
    async consumeAttempt(keyHash, windowSeconds) {
      const existing = fakeDb.get(keyHash);
      if (!existing || existing.resetAtMs <= clock) {
        const next = { attempts: 1, resetAtMs: clock + windowSeconds * 1000 };
        fakeDb.set(keyHash, next);
        return next;
      }
      existing.attempts += 1;
      return { ...existing };
    },
    async resetKey(keyHash) {
      fakeDb.delete(keyHash);
    },
  };

  for (let i = 1; i <= 5; i++) {
    const res = await consumeRateLimitWithFallback("pin", "9.9.9.9", mockBackend, {
      pepper: "test-pepper",
      nowMs: clock,
    });
    assert.equal(res.allowed, true, `attempt ${i} must be allowed`);
  }
  const blocked = await consumeRateLimitWithFallback(
    "pin",
    "9.9.9.9",
    mockBackend,
    { pepper: "test-pepper", nowMs: clock }
  );
  assert.equal(blocked.allowed, false, "6th attempt must be blocked");
  assert.equal(blocked.retryAfterSec, 900);

  // Window expiry re-allows
  clock += 901 * 1000;
  const afterWindow = await consumeRateLimitWithFallback(
    "pin",
    "9.9.9.9",
    mockBackend,
    { pepper: "test-pepper", nowMs: clock }
  );
  assert.equal(afterWindow.allowed, true, "must unlock after window expires");

  // Reset clears persistent record
  await resetRateLimitWithFallback("pin", "9.9.9.9", mockBackend, {
    pepper: "test-pepper",
  });
  assert.equal(fakeDb.size, 0, "reset must delete persistent row");

  // 5. Graceful fallback to in-memory when DB backend throws or returns null
  const failingBackend: PersistentRateLimitBackend = {
    async consumeAttempt() {
      throw new Error("relation auth_rate_limits does not exist");
    },
    async resetKey() {
      throw new Error("relation auth_rate_limits does not exist");
    },
  };
  await resetRateLimitWithFallback("admin-login", "8.8.8.8", failingBackend);
  for (let i = 1; i <= 5; i++) {
    const res = await consumeRateLimitWithFallback(
      "admin-login",
      "8.8.8.8",
      failingBackend,
      { nowMs: now }
    );
    assert.equal(res.allowed, true, `fallback attempt ${i} must be allowed`);
  }
  const fallbackBlocked = await consumeRateLimitWithFallback(
    "admin-login",
    "8.8.8.8",
    failingBackend,
    { nowMs: now }
  );
  assert.equal(
    fallbackBlocked.allowed,
    false,
    "fallback must still block 6th attempt"
  );

  // Reset must never throw even when DB backend throws
  await resetRateLimitWithFallback("admin-login", "8.8.8.8", failingBackend);
  const afterReset = await consumeRateLimitWithFallback(
    "admin-login",
    "8.8.8.8",
    failingBackend,
    { nowMs: now }
  );
  assert.equal(afterReset.allowed, true, "fallback reset must unlock");

  console.log("rate-limit-core self-check passed (all assertions OK)");
}

void runTests();
