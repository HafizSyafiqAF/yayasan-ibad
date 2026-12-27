import assert from "node:assert/strict";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  resolveSupabaseCspOrigin,
} from "./headers";

// 1. Supabase origin resolution
assert.equal(
  resolveSupabaseCspOrigin("https://abcxyz.supabase.co/rest/v1"),
  "https://abcxyz.supabase.co",
  "should pin exact https Supabase origin"
);
assert.equal(
  resolveSupabaseCspOrigin("http://insecure.supabase.co"),
  "https://*.supabase.co",
  "should reject non-https Supabase URL"
);
assert.equal(
  resolveSupabaseCspOrigin("https://your-project-ref.supabase.co"),
  "https://*.supabase.co",
  "should ignore placeholder Supabase URL"
);
assert.equal(
  resolveSupabaseCspOrigin(undefined),
  "https://*.supabase.co",
  "should fall back safely when unset"
);

// 2. Production CSP must never allow unsafe-eval and must enforce HTTPS upgrades
const prodCsp = buildContentSecurityPolicy({
  isProduction: true,
  supabaseUrl: "https://demo123.supabase.co",
});
assert.ok(!prodCsp.includes("'unsafe-eval'"), "production CSP must not allow unsafe-eval");
assert.ok(prodCsp.includes("frame-ancestors 'none'"), "must block framing");
assert.ok(prodCsp.includes("object-src 'none'"), "must block plugins/objects");
assert.ok(
  prodCsp.includes("img-src 'self' data: blob: https://demo123.supabase.co"),
  "img-src must permit blob, data, and pinned Supabase origin"
);
assert.ok(
  prodCsp.includes("connect-src 'self' https://demo123.supabase.co"),
  "connect-src must permit self and pinned Supabase origin"
);
assert.ok(
  prodCsp.includes("upgrade-insecure-requests"),
  "production CSP must include upgrade-insecure-requests"
);

// 3. Dev CSP omits upgrade-insecure-requests so local LAN HTTP testing keeps working
const devCsp = buildContentSecurityPolicy({
  isProduction: false,
  supabaseUrl: "https://demo123.supabase.co",
});
assert.ok(!devCsp.includes("upgrade-insecure-requests"), "dev CSP must allow local HTTP");
assert.ok(devCsp.includes("'unsafe-eval'"), "dev CSP allows HMR eval");

// 4. HSTS only in production; Permissions-Policy always present
const prodHeaders = buildSecurityHeaders({
  isProduction: true,
  supabaseUrl: "https://demo123.supabase.co",
});
const prodMap = new Map(prodHeaders.map((h) => [h.key, h.value]));
assert.equal(
  prodMap.get("Strict-Transport-Security"),
  "max-age=63072000; includeSubDomains"
);
assert.equal(
  prodMap.get("Permissions-Policy"),
  "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
);
assert.equal(prodMap.get("X-Frame-Options"), "DENY");
assert.equal(prodMap.get("X-Content-Type-Options"), "nosniff");

const devHeaders = buildSecurityHeaders({
  isProduction: false,
  supabaseUrl: "https://demo123.supabase.co",
});
assert.equal(
  devHeaders.some((h) => h.key === "Strict-Transport-Security"),
  false,
  "HSTS should not be emitted in local HTTP dev"
);

console.log("security/headers self-check passed (all assertions OK)");
