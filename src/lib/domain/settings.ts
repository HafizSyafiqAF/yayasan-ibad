import { z } from "zod";

export const FoundationSettingsSchema = z.object({
  foundation_name: z
    .string()
    .trim()
    .min(2, "Nama yayasan minimal 2 karakter.")
    .max(100, "Nama yayasan maksimal 100 karakter."),
  chairperson_name: z
    .string()
    .trim()
    .min(2, "Nama Ketua minimal 2 karakter.")
    .max(100, "Nama Ketua maksimal 100 karakter."),
  treasurer_name: z
    .string()
    .trim()
    .min(2, "Nama Bendahara minimal 2 karakter.")
    .max(100, "Nama Bendahara maksimal 100 karakter."),
});

export const ChangeFamilyPinSchema = z
  .object({
    new_pin: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "PIN Keluarga harus tepat 6 digit angka."),
    confirm_pin: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Konfirmasi PIN harus tepat 6 digit angka."),
    revoke_existing_sessions: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.new_pin !== data.confirm_pin) {
      ctx.addIssue({
        code: "custom",
        path: ["confirm_pin"],
        message: "Konfirmasi PIN tidak cocok dengan PIN baru.",
      });
    }
  });

export const CategoryCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(60, "Nama kategori maksimal 60 karakter."),
});

export const CategoryUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama kategori minimal 2 karakter.")
      .max(60, "Nama kategori maksimal 60 karakter.")
      .optional(),
    is_active: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.is_active === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Minimal satu perubahan kategori harus dikirim.",
      });
    }
  });

export const FiscalYearCreateSchema = z.object({
  year: z.coerce
    .number()
    .int("Tahun buku harus bilangan bulat.")
    .min(2020, "Tahun buku minimal 2020.")
    .max(2100, "Tahun buku maksimal 2100."),
  notes: z
    .string()
    .trim()
    .max(200, "Catatan maksimal 200 karakter.")
    .optional()
    .default(""),
});

export const FiscalYearUpdateSchema = z
  .object({
    is_closed: z.boolean().optional(),
    notes: z
      .string()
      .trim()
      .max(200, "Catatan maksimal 200 karakter.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.is_closed === undefined && data.notes === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["is_closed"],
        message: "Minimal satu perubahan tahun buku harus dikirim.",
      });
    }
  });

export function nextPinVersion(currentVersion: string): string {
  const parsed = Number.parseInt(currentVersion, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return "2";
  return String(parsed + 1);
}
