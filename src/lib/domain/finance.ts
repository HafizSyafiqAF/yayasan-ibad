import { z } from "zod";

export const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const MONTHS_SHORT_ID = [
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
] as const;

export const MAX_AMOUNT_RUPIAH = 1_000_000_000;

export function formatNumberId(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) {
    return `(Rp ${formatNumberId(Math.abs(rounded))})`;
  }
  return `Rp ${formatNumberId(rounded)}`;
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isSafeInteger(num) || num < 0) return 0;
  return Math.min(num, MAX_AMOUNT_RUPIAH);
}

export function isValidIsoDate(val: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 2020 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const ReceiptPathSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      /^(incomes|expenses)\/20\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|pdf)$/i.test(
        v
      ),
    "Path bukti lampiran tidak valid."
  )
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const IncomeReceiptPathSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      /^incomes\/20\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|pdf)$/i.test(
        v
      ),
    "Path bukti pemasukan tidak valid."
  )
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const ExpenseReceiptPathSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      /^expenses\/20\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|pdf)$/i.test(
        v
      ),
    "Path bukti pengeluaran tidak valid."
  )
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

const OptionalIsoDateSchema = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || isValidIsoDate(v),
    "Format tanggal harus YYYY-MM-DD yang valid."
  )
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const BatchIncomeEntrySchema = z.object({
  member_id: z.string().uuid("ID anggota tidak valid."),
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat.")
    .min(0, "Nominal tidak boleh negatif.")
    .max(MAX_AMOUNT_RUPIAH, "Nominal melebihi batas maksimum."),
  paid_at: OptionalIsoDateSchema,
  note: z
    .string()
    .trim()
    .max(250, "Catatan maksimal 250 karakter.")
    .optional()
    .default(""),
  receipt_path: IncomeReceiptPathSchema,
});

export const BatchIncomeSchema = z
  .object({
    year: z.coerce.number().int().min(2020).max(2100),
    month: z.coerce.number().int().min(1).max(12),
    switch_from_historical: z.boolean().optional(),
    entries: z
      .array(BatchIncomeEntrySchema)
      .max(200, "Jumlah baris melebihi batas sekali simpan."),
  })
  .superRefine((data, ctx) => {
    if (data.entries.length === 0 && data.switch_from_historical === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["entries"],
        message: "Minimal satu perubahan pemasukan harus dikirim.",
      });
    }
  });

export const ExpenseInputSchema = z.object({
  expense_date: z
    .string()
    .trim()
    .refine(isValidIsoDate, "Tanggal pengeluaran tidak valid (YYYY-MM-DD)."),
  category_id: z.string().uuid("Pilih kategori pengeluaran yang valid."),
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat.")
    .min(1, "Nominal pengeluaran harus lebih dari Rp 0.")
    .max(MAX_AMOUNT_RUPIAH, "Nominal melebihi batas maksimum."),
  recipient: z
    .string()
    .trim()
    .min(1, "Penerima atau tujuan wajib diisi.")
    .max(120, "Penerima maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(300, "Keterangan maksimal 300 karakter.")
    .optional()
    .default(""),
  receipt_path: ExpenseReceiptPathSchema,
  is_receipt_public: z.boolean().default(true),
  is_historical_recap: z.boolean().optional().default(false),
});

export interface MonthlyLedgerRow {
  month: number;
  monthLabel: string;
  openingBalance: number;
  income: number;
  detailIncome: number;
  historicalIncome: number | null;
  incomeSource: "detail" | "historical" | "none";
  expense: number;
  closingBalance: number;
  hasActivity: boolean;
}

export interface YearlyLedgerSummary {
  year: number;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  netChange: number;
  closingBalance: number;
  months: MonthlyLedgerRow[];
}

export function computeYearlyLedger(params: {
  year: number;
  openingBalance: number;
  detailIncomeByMonth: Map<number, number>;
  overrideByMonth: Map<
    number,
    { historical_amount: number; use_override: boolean }
  >;
  expenseByMonth: Map<number, number>;
}): YearlyLedgerSummary {
  const { year, openingBalance, detailIncomeByMonth, overrideByMonth, expenseByMonth } =
    params;

  let running = openingBalance;
  let totalIncome = 0;
  let totalExpense = 0;
  const months: MonthlyLedgerRow[] = [];

  for (let m = 1; m <= 12; m++) {
    const detailIn = detailIncomeByMonth.get(m) ?? 0;
    const ov = overrideByMonth.get(m);
    const expense = expenseByMonth.get(m) ?? 0;

    let income = detailIn;
    let incomeSource: "detail" | "historical" | "none" =
      detailIn > 0 ? "detail" : "none";

    // Honor active historical override strictly until Admin explicitly disables use_override
    if (ov && ov.use_override) {
      income = ov.historical_amount;
      incomeSource = ov.historical_amount > 0 ? "historical" : "none";
    }

    const monthOpening = running;
    const monthClosing = monthOpening + income - expense;
    const hasActivity = income > 0 || expense > 0;

    running = monthClosing;
    totalIncome += income;
    totalExpense += expense;

    months.push({
      month: m,
      monthLabel: `${MONTHS_SHORT_ID[m - 1]}-${String(year).slice(-2)}`,
      openingBalance: monthOpening,
      income,
      detailIncome: detailIn,
      historicalIncome: ov ? ov.historical_amount : null,
      incomeSource,
      expense,
      closingBalance: monthClosing,
      hasActivity,
    });
  }

  return {
    year,
    openingBalance,
    totalIncome,
    totalExpense,
    netChange: totalIncome - totalExpense,
    closingBalance: openingBalance + totalIncome - totalExpense,
    months,
  };
}
