import assert from "node:assert/strict";
import {
  hashPin,
  verifyPin,
  signFamilyToken,
  verifyFamilyToken,
  checkPinRateLimit,
  recordPinFailure,
  resetPinRateLimit,
} from "./pin-crypto";

// 1. PIN hashing & verification
const stored = hashPin("240899");
assert.ok(stored.startsWith("scrypt$"), "hash should use scrypt prefix");
assert.equal(verifyPin("240899", stored), true, "valid PIN must pass");
assert.equal(verifyPin("000000", stored), false, "wrong PIN must fail");
assert.equal(verifyPin("240899", "invalid-format"), false, "malformed hash must fail");

// 2. Signed family session token + version revocation + expiry
const secret = "a-very-strong-test-secret-with-at-least-32-chars";
const now = 1_700_000_000_000;
const token = signFamilyToken("1", secret, now);
assert.equal(verifyFamilyToken(token, "1", secret, now + 1000), true, "valid token must pass");
assert.equal(verifyFamilyToken(token, "2", secret, now + 1000), false, "revoked pin version must fail");
assert.equal(verifyFamilyToken(token + "x", "1", secret, now + 1000), false, "tampered token must fail");
assert.equal(
  verifyFamilyToken(token, "1", secret, now + 31 * 24 * 60 * 60 * 1000),
  false,
  "expired token must fail"
);

// 3. Rate limit lockout after 5 failures
const key = "pin:127.0.0.1";
resetPinRateLimit(key);
for (let i = 0; i < 5; i++) {
  assert.equal(checkPinRateLimit(key, now).allowed, true);
  recordPinFailure(key, now);
}
assert.equal(checkPinRateLimit(key, now).allowed, false, "6th attempt must be rate-limited");
assert.equal(
  checkPinRateLimit(key, now + 16 * 60 * 1000).allowed,
  true,
  "rate limit must reset after window"
);

console.log("pin-crypto self-check passed (all assertions OK)");
