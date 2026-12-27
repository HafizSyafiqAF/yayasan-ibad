import { z } from "zod";

export const ADMIN_USERNAME_REGEX = /^[a-z0-9._-]{3,30}$/;

export const AdminIdentifierLoginSchema = z
  .object({
    identifier: z.string().trim().max(120).optional(),
    email: z.string().trim().max(120).optional(),
    password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(128),
  })
  .transform((val) => ({
    identifier: (val.identifier ?? val.email ?? "").trim(),
    password: val.password,
  }))
  .refine((val) => val.identifier.length >= 3, {
    path: ["identifier"],
    message: "Isi username atau email pengurus.",
  });

export const AdminResetRequestSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Isi username atau email pengurus.")
    .max(120, "Username atau email terlalu panjang."),
});

export const NewPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .max(128, "Kata sandi terlalu panjang."),
    confirm_password: z.string().min(1, "Ulangi kata sandi baru."),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirm_password) {
      ctx.addIssue({
        code: "custom",
        path: ["confirm_password"],
        message: "Konfirmasi kata sandi tidak cocok.",
      });
    }
  });

export const AdminUsernamesUpdateSchema = z
  .object({
    accounts: z
      .array(
        z.object({
          email: z.string().trim().toLowerCase().email("Email tidak valid."),
          username: z.string().trim().toLowerCase(),
        })
      )
      .min(1, "Minimal satu akun pengurus diperlukan.")
      .max(20, "Terlalu banyak akun."),
  })
  .superRefine((data, ctx) => {
    const seenUsernames = new Set<string>();
    const seenEmails = new Set<string>();

    data.accounts.forEach((acc, idx) => {
      if (seenEmails.has(acc.email)) {
        ctx.addIssue({
          code: "custom",
          path: ["accounts", idx, "email"],
          message: `Email ${acc.email} duplikat.`,
        });
      }
      seenEmails.add(acc.email);

      if (acc.username === "") return;

      if (!ADMIN_USERNAME_REGEX.test(acc.username)) {
        ctx.addIssue({
          code: "custom",
          path: ["accounts", idx, "username"],
          message:
            "Username harus 3-30 karakter (huruf kecil, angka, titik, strip, atau garis bawah).",
        });
        return;
      }

      if (seenUsernames.has(acc.username)) {
        ctx.addIssue({
          code: "custom",
          path: ["accounts", idx, "username"],
          message: `Username "${acc.username}" tidak boleh dipakai dua akun sekaligus.`,
        });
      }
      seenUsernames.add(acc.username);
    });
  });

/**
 * Parses env fallback format: "bendahara:a@gmail.com,ketua:b@gmail.com"
 * Strictly filters against allowlisted adminEmails.
 */
export function parseAdminUsernamesEnv(
  rawEnv: string | undefined,
  adminEmails: string[]
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!rawEnv) return result;
  const allowed = new Set(adminEmails.map((e) => e.trim().toLowerCase()));

  for (const part of rawEnv.split(",")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const uname = part.slice(0, idx).trim().toLowerCase();
    const email = part.slice(idx + 1).trim().toLowerCase();
    if (ADMIN_USERNAME_REGEX.test(uname) && allowed.has(email)) {
      result[uname] = email;
    }
  }
  return result;
}

/**
 * Parses stored JSON map { "bendahara": "a@gmail.com" } safely.
 * Strictly filters against allowlisted adminEmails.
 */
export function parseAdminUsernamesJson(
  rawJson: string | undefined | null,
  adminEmails: string[]
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!rawJson) return result;
  const allowed = new Set(adminEmails.map((e) => e.trim().toLowerCase()));

  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return result;
    }
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v !== "string") continue;
      const uname = k.trim().toLowerCase();
      const email = v.trim().toLowerCase();
      if (ADMIN_USERNAME_REGEX.test(uname) && allowed.has(email)) {
        result[uname] = email;
      }
    }
  } catch {
    return result;
  }
  return result;
}

/**
 * Resolves either an admin username or email to a verified allowlisted admin email.
 * Returns null if unknown or not allowlisted.
 */
export function resolveAdminIdentifier(
  identifier: string,
  adminEmails: string[],
  usernameMap: Record<string, string>
): string | null {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return null;

  const allowed = new Set(adminEmails.map((e) => e.trim().toLowerCase()));

  if (normalized.includes("@")) {
    return allowed.has(normalized) ? normalized : null;
  }

  if (!ADMIN_USERNAME_REGEX.test(normalized)) {
    return null;
  }

  const mappedEmail = usernameMap[normalized]?.trim().toLowerCase();
  if (!mappedEmail || !allowed.has(mappedEmail)) {
    return null;
  }
  return mappedEmail;
}

/**
 * Ensures post-callback redirect path stays strictly inside allowed internal admin paths.
 */
export function sanitizeInternalNextPath(nextParam: string | null): string {
  if (!nextParam) return "/admin/reset-sandi";
  if (nextParam === "/admin/reset-sandi" || nextParam === "/admin") {
    return nextParam;
  }
  return "/admin/reset-sandi";
}
