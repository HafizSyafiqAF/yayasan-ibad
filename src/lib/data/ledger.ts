import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { computeYearlyLedger, type YearlyLedgerSummary } from "@/lib/domain/finance";

export interface FiscalYearRecord {
  year: number;
  opening_balance: number;
  is_opening_locked: boolean;
  is_closed: boolean;
  notes: string;
}

export async function listFiscalYears(): Promise<FiscalYearRecord[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("fiscal_years")
    .select("year, opening_balance, is_opening_locked, is_closed, notes")
    .order("year", { ascending: true });

  if (error) {
    throw new Error("Gagal memuat daftar tahun buku.");
  }

  return (data ?? []).map((row) => ({
    year: Number(row.year),
    opening_balance: Number(row.opening_balance),
    is_opening_locked: Boolean(row.is_opening_locked),
    is_closed: Boolean(row.is_closed),
    notes: String(row.notes ?? ""),
  }));
}

export async function fetchPaginatedRows<T>(
  fetchPage: (
    from: number,
    to: number
  ) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const result: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    if (data && data.length > 0) result.push(...data);
    if (!data || data.length < pageSize) break;
  }
  return result;
}

export async function getYearlyLedger(
  year: number,
  options?: {
    preloadedFiscalYear?: FiscalYearRecord;
    preloadedExpenses?: Array<{ month: number; amount: number }>;
  }
): Promise<{
  fiscalYear: FiscalYearRecord;
  ledger: YearlyLedgerSummary;
}> {
  const supabase = createSupabaseAdminClient();

  let fiscalYear: FiscalYearRecord;
  if (options?.preloadedFiscalYear && options.preloadedFiscalYear.year === year) {
    fiscalYear = options.preloadedFiscalYear;
  } else {
    const { data: fyRow, error: fyErr } = await supabase
      .from("fiscal_years")
      .select("year, opening_balance, is_opening_locked, is_closed, notes")
      .eq("year", year)
      .maybeSingle();

    if (fyErr || !fyRow) {
      throw new Error(`Tahun buku ${year} tidak ditemukan.`);
    }

    fiscalYear = {
      year: Number(fyRow.year),
      opening_balance: Number(fyRow.opening_balance),
      is_opening_locked: Boolean(fyRow.is_opening_locked),
      is_closed: Boolean(fyRow.is_closed),
      notes: String(fyRow.notes ?? ""),
    };
  }

  const [incomes, overrides, expenses] = await Promise.all([
    fetchPaginatedRows<{ month: number; amount: number }>(async (from, to) =>
      supabase
        .from("infaq_incomes")
        .select("month, amount")
        .eq("year", year)
        .range(from, to)
    ),
    supabase
      .from("monthly_income_overrides")
      .select("month, historical_amount, use_override")
      .eq("year", year)
      .then((res) => {
        if (res.error) throw new Error("Gagal memuat rekap historis.");
        return res.data ?? [];
      }),
    options?.preloadedExpenses
      ? Promise.resolve(options.preloadedExpenses)
      : fetchPaginatedRows<{ month: number; amount: number }>(async (from, to) =>
          supabase
            .from("infaq_expenses")
            .select("month, amount")
            .eq("year", year)
            .range(from, to)
        ),
  ]);

  const detailIncomeByMonth = new Map<number, number>();
  for (const row of incomes) {
    const m = Number(row.month);
    detailIncomeByMonth.set(
      m,
      (detailIncomeByMonth.get(m) ?? 0) + Number(row.amount)
    );
  }

  const overrideByMonth = new Map<
    number,
    { historical_amount: number; use_override: boolean }
  >();
  for (const row of overrides) {
    overrideByMonth.set(Number(row.month), {
      historical_amount: Number(row.historical_amount),
      use_override: Boolean(row.use_override),
    });
  }

  const expenseByMonth = new Map<number, number>();
  for (const row of expenses) {
    const m = Number(row.month);
    expenseByMonth.set(m, (expenseByMonth.get(m) ?? 0) + Number(row.amount));
  }

  const ledger = computeYearlyLedger({
    year,
    openingBalance: fiscalYear.opening_balance,
    detailIncomeByMonth,
    overrideByMonth,
    expenseByMonth,
  });

  return { fiscalYear, ledger };
}

/**
 * Automatically carries forward closing balance from `changedYear` into subsequent
 * unlocked fiscal years (e.g., adding Dec 2026 updates 2027 opening_balance).
 */
export async function syncSubsequentFiscalYearOpenings(
  changedYear: number
): Promise<void> {
  const supabase = createSupabaseAdminClient();
  const allYears = await listFiscalYears();
  const targetYears = allYears.filter((fy) => fy.year >= changedYear);
  if (targetYears.length < 2) return;

  let prevClosing: number | null = null;
  for (const fy of targetYears) {
    let workingFy = fy;
    if (
      prevClosing !== null &&
      !fy.is_opening_locked &&
      fy.opening_balance !== prevClosing
    ) {
      await supabase
        .from("fiscal_years")
        .update({ opening_balance: prevClosing })
        .eq("year", fy.year);
      workingFy = { ...fy, opening_balance: prevClosing };
    }
    const { ledger } = await getYearlyLedger(workingFy.year, {
      preloadedFiscalYear: workingFy,
    });
    prevClosing = ledger.closingBalance;
  }
}
