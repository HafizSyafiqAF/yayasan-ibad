import assert from "node:assert/strict";
import {
  AdminIdentifierLoginSchema,
  AdminUsernamesUpdateSchema,
  NewPasswordSchema,
  parseAdminUsernamesEnv,
  parseAdminUsernamesJson,
  resolveAdminIdentifier,
  sanitizeInternalNextPath,
} from "./admin-auth";

function run() {
  const admins = ["bendahara@gmail.com", "ketua@gmail.com"];

  // Env & JSON parsing strictly drops non-admin emails and bad usernames
  const envMap = parseAdminUsernamesEnv(
    "bendahara:bendahara@gmail.com,hacker:evil@gmail.com,bad user:ketua@gmail.com",
    admins
  );
  assert.deepEqual(envMap, { bendahara: "bendahara@gmail.com" });

  const jsonMap = parseAdminUsernamesJson(
    JSON.stringify({
      ketua: "ketua@gmail.com",
      intruder: "other@gmail.com",
      "no@sign": "bendahara@gmail.com",
    }),
    admins
  );
  assert.deepEqual(jsonMap, { ketua: "ketua@gmail.com" });

  const merged = { ...envMap, ...jsonMap };

  // Resolution by username or email (case-insensitive)
  assert.equal(
    resolveAdminIdentifier("Bendahara", admins, merged),
    "bendahara@gmail.com"
  );
  assert.equal(
    resolveAdminIdentifier("KETUA@GMAIL.COM", admins, merged),
    "ketua@gmail.com"
  );
  assert.equal(resolveAdminIdentifier("unknown", admins, merged), null);
  assert.equal(resolveAdminIdentifier("outsider@gmail.com", admins, merged), null);

  // Login schema accepts identifier OR legacy email
  assert.equal(
    AdminIdentifierLoginSchema.safeParse({
      identifier: "bendahara",
      password: "password123",
    }).success,
    true
  );
  assert.equal(
    AdminIdentifierLoginSchema.safeParse({
      email: "ketua@gmail.com",
      password: "password123",
    }).success,
    true
  );

  // Update usernames schema rejects duplicates & invalid chars
  assert.equal(
    AdminUsernamesUpdateSchema.safeParse({
      accounts: [
        { email: "bendahara@gmail.com", username: "bendahara" },
        { email: "ketua@gmail.com", username: "ketua" },
      ],
    }).success,
    true
  );
  assert.equal(
    AdminUsernamesUpdateSchema.safeParse({
      accounts: [
        { email: "bendahara@gmail.com", username: "sama" },
        { email: "ketua@gmail.com", username: "sama" },
      ],
    }).success,
    false
  );
  assert.equal(
    AdminUsernamesUpdateSchema.safeParse({
      accounts: [{ email: "bendahara@gmail.com", username: "ada spasi" }],
    }).success,
    false
  );

  // Password validation
  assert.equal(
    NewPasswordSchema.safeParse({
      password: "SandiBaru123",
      confirm_password: "SandiBaru123",
    }).success,
    true
  );
  assert.equal(
    NewPasswordSchema.safeParse({
      password: "short",
      confirm_password: "short",
    }).success,
    false
  );
  assert.equal(
    NewPasswordSchema.safeParse({
      password: "SandiBaru123",
      confirm_password: "BedaPassword",
    }).success,
    false
  );

  // Open-redirect guard
  assert.equal(sanitizeInternalNextPath("/admin/reset-sandi"), "/admin/reset-sandi");
  assert.equal(sanitizeInternalNextPath("/admin"), "/admin");
  assert.equal(sanitizeInternalNextPath(null), "/admin/reset-sandi");
  assert.equal(sanitizeInternalNextPath("https://evil.com"), "/admin/reset-sandi");
  assert.equal(sanitizeInternalNextPath("//evil.com"), "/admin/reset-sandi");

  console.log("admin-auth.test.ts: all assertions passed");
}

run();
