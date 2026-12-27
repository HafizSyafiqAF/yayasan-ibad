import { z } from "zod";

export const MEMBER_STATUSES = [
  "aktif",
  "aktif_kk",
  "gabung_kk",
  "anak",
  "almarhum",
] as const;

export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBER_GENERATIONS = ["0", "I", "II", "III", "IV"] as const;
export type MemberGeneration = (typeof MEMBER_GENERATIONS)[number];

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  aktif: "Aktif",
  aktif_kk: "Aktif (KK)",
  gabung_kk: "Gabung KK",
  anak: "Anak",
  almarhum: "Almarhum",
};

export interface FamilyBranch {
  id: string;
  name: string;
  sort_order: number;
}

export interface MemberRecord {
  id: string;
  member_number: number;
  branch_id: string;
  branch_name: string;
  generation: MemberGeneration;
  full_name: string;
  status: MemberStatus;
  birth_date: string | null;
  death_date: string | null;
  paired_with_member_id: string | null;
  paired_with_name: string | null;
  sort_order: number;
  has_transactions: boolean;
}

function isValidCalendarDate(val: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const isoDateOptional = z
  .string()
  .trim()
  .refine(
    (val) => val === "" || isValidCalendarDate(val),
    "Tanggal tidak valid (gunakan tanggal kalender YYYY-MM-DD)."
  )
  .transform((val) => (val === "" ? null : val))
  .nullable()
  .optional();

const uuidOptional = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === "" ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        val
      ),
    "Referensi anggota tidak valid."
  )
  .transform((val) => (val === "" ? null : val))
  .nullable()
  .optional();

export const MemberInputSchema = z.object({
  member_number: z.coerce
    .number()
    .int("Nomor anggota harus bilangan bulat.")
    .min(1, "Nomor anggota minimal 1.")
    .max(9999, "Nomor anggota maksimal 9999.")
    .optional(),
  branch_id: z.string().uuid("Pilih cabang keluarga yang valid."),
  generation: z.enum(MEMBER_GENERATIONS, {
    message: "Pilih generasi 0, I, II, III, atau IV.",
  }),
  full_name: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  status: z.enum(MEMBER_STATUSES, {
    message: "Pilih status anggota yang valid.",
  }),
  birth_date: isoDateOptional,
  death_date: isoDateOptional,
  paired_with_member_id: uuidOptional,
}).superRefine((data, ctx) => {
  if (data.birth_date && data.death_date && data.death_date < data.birth_date) {
    ctx.addIssue({
      code: "custom",
      path: ["death_date"],
      message: "Tanggal wafat tidak boleh lebih awal dari tanggal lahir.",
    });
  }
});

export type MemberInput = z.infer<typeof MemberInputSchema>;

export function calculateMemberAge(
  birthDate: string | null,
  status: MemberStatus,
  refDate: Date = new Date()
): string {
  if (status === "almarhum") return "Alm.";
  if (!birthDate) return "-";

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return "-";

  const bYear = Number(match[1]);
  const bMonth = Number(match[2]);
  const bDay = Number(match[3]);

  const rYear = refDate.getFullYear();
  const rMonth = refDate.getMonth() + 1;
  const rDay = refDate.getDate();

  let age = rYear - bYear;
  if (rMonth < bMonth || (rMonth === bMonth && rDay < bDay)) {
    age -= 1;
  }

  return age >= 0 ? String(age) : "-";
}

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function formatShortDateId(isoDate: string | null): string {
  if (!isoDate) return "-";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const day = Number(match[3]);
  const monthIdx = Number(match[2]) - 1;
  const year = match[1];
  const monthLabel = MONTHS_SHORT_ID[monthIdx] ?? match[2];
  return `${day} ${monthLabel} ${year}`;
}
