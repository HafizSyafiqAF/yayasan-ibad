import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  fetchPaginatedRows,
  listFiscalYears,
} from "@/lib/data/ledger";
import { computeYearlyLedger } from "@/lib/domain/finance";
import {
  projectPortalExpenseItem,
  projectPortalMonthlyRow,
  selectPortalDisplayYear,
  type PortalExpenseItem,
  type PortalMonthlyRow,
} from "@/lib/domain/portal";

export type { PortalExpenseItem, PortalMonthlyRow };

export class PortalYearNotFoundError extends Error {
  constructor(year: number) {
    super(`Tahun buku ${year} tidak ditemukan.`);
    this.name = "PortalYearNotFoundError";
  }
}

export interface PortalBalancePayload {
  year: number;
  isClosed: boolean;
  availableYears: number[];
  foundationName: string;
  chairpersonName: string;
  treasurerName: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  netChange: number;
  closingBalance: number;
  categoryBreakdown: PortalCategorySummary[];
  months: PortalMonthlyRow[];
}

export interface PortalCategorySummary {
  categoryName: string;
  transactionCount: number;
  totalAmount: number;
  percentage: number;
}

export interface PortalExpensesPayload {
  year: number;
  availableYears: number[];
  foundationName: string;
  totalExpense: number;
  transactionCount: number;
  categoryBreakdown: PortalCategorySummary[];
  expenses: PortalExpenseItem[];
}

async function getPublicFoundationSettings(): Promise<{
  foundationName: string;
  chairpersonName: string;
  treasurerName: string;
}> {
  const supabase = createSupabaseAdminClient();
  // Explicitly allowlist ONLY public display keys — NEVER select family_pin_hash
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["foundation_name", "chairperson_name", "treasurer_name"]);

  const map = new Map((data ?? []).map((r) => [String(r.key), String(r.value)]));
  return {
    foundationName: map.get("foundation_name") ?? "Yayasan Ibad el Rahman",
    chairpersonName: map.get("chairperson_name") ?? "Hj. Lisda Novita Zahara Lu'lu",
    treasurerName: map.get("treasurer_name") ?? "Hj. Dani Rosdiani",
  };
}

/**
 * Privacy-safe monthly balance report for Portal Keluarga.
 * Strictly strips member/donor details and internal override metadata.
 */
export async function getPortalBalanceData(
  requestedYear?: number,
  options?: { strictYear?: boolean }
): Promise<PortalBalancePayload> {
  const supabase = createSupabaseAdminClient();
  // Round 1: fetch fiscal years, public foundation settings, and categories in parallel
  const [fiscalYears, settings, categoriesRes] = await Promise.all([
    listFiscalYears(),
    getPublicFoundationSettings(),
    supabase.from("expense_categories").select("id, name"),
  ]);

  if (categoriesRes.error) {
    throw new Error("Gagal memuat kategori pengeluaran.");
  }

  const availableYears = fiscalYears.map((fy) => fy.year);
  if (availableYears.length === 0) {
    throw new Error("Belum ada tahun buku yang tersedia.");
  }

  const year = selectPortalDisplayYear({
    fiscalYears,
    requestedYear,
    strictRequestedYear: options?.strictYear ?? false,
  });

  if (year === null) {
    throw new PortalYearNotFoundError(requestedYear ?? 0);
  }

  const selectedFiscalYear = fiscalYears.find((fy) => fy.year === year);
  if (!selectedFiscalYear) {
    throw new PortalYearNotFoundError(year);
  }

  // Round 2: fetch expenses, incomes, and historical overrides in ONE parallel batch
  const [expRows, incomeRows, overridesRes] = await Promise.all([
    fetchPaginatedRows<{
      month: number;
      category_id: string;
      amount: number;
    }>(async (from, to) =>
      supabase
        .from("infaq_expenses")
        .select("month, category_id, amount")
        .eq("year", year)
        .range(from, to)
    ),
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
      .eq("year", year),
  ]);

  if (overridesRes.error) {
    throw new Error("Gagal memuat rekap historis.");
  }

  const detailIncomeByMonth = new Map<number, number>();
  for (const row of incomeRows) {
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
  for (const row of overridesRes.data ?? []) {
    overrideByMonth.set(Number(row.month), {
      historical_amount: Number(row.historical_amount),
      use_override: Boolean(row.use_override),
    });
  }

  const expenseByMonth = new Map<number, number>();
  for (const row of expRows) {
    const m = Number(row.month);
    expenseByMonth.set(m, (expenseByMonth.get(m) ?? 0) + Number(row.amount));
  }

  const fiscalYear = selectedFiscalYear;
  const ledger = computeYearlyLedger({
    year,
    openingBalance: fiscalYear.opening_balance,
    detailIncomeByMonth,
    overrideByMonth,
    expenseByMonth,
  });

  const catNameById = new Map(
    (categoriesRes.data ?? []).map((c) => [String(c.id), String(c.name)])
  );

  // Build concise public monthly expense category summary & annual category breakdown
  const catsByMonth = new Map<number, Set<string>>();
  const catStats = new Map<string, { count: number; total: number }>();
  let totalExpFromRows = 0;

  for (const row of expRows) {
    const m = Number(row.month);
    const amount = Number(row.amount);
    const cname = catNameById.get(String(row.category_id)) ?? "Lainnya";
    totalExpFromRows += amount;

    const prev = catStats.get(cname) ?? { count: 0, total: 0 };
    prev.count += 1;
    prev.total += amount;
    catStats.set(cname, prev);

    if (catNameById.has(String(row.category_id))) {
      let set = catsByMonth.get(m);
      if (!set) {
        set = new Set<string>();
        catsByMonth.set(m, set);
      }
      set.add(cname);
    }
  }

  const categoryBreakdown: PortalCategorySummary[] = Array.from(
    catStats.entries()
  )
    .map(([categoryName, st]) => ({
      categoryName,
      transactionCount: st.count,
      totalAmount: st.total,
      percentage: totalExpFromRows > 0 ? (st.total / totalExpFromRows) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const months: PortalMonthlyRow[] = ledger.months.map((m) =>
    projectPortalMonthlyRow(m, Array.from(catsByMonth.get(m.month) ?? []))
  );

  return {
    year,
    isClosed: fiscalYear.is_closed,
    availableYears,
    ...settings,
    openingBalance: ledger.openingBalance,
    totalIncome: ledger.totalIncome,
    totalExpense: ledger.totalExpense,
    netChange: ledger.netChange,
    closingBalance: ledger.closingBalance,
    categoryBreakdown,
    months,
  };
}

/**
 * Privacy-safe transparent expense list for Portal Keluarga.
 * Never returns raw storage receipt paths or admin user IDs.
 */
export async function getPortalExpensesData(
  requestedYear?: number,
  options?: { strictYear?: boolean }
): Promise<PortalExpensesPayload> {
  const supabase = createSupabaseAdminClient();
  const [fiscalYears, settings, categoriesRes] = await Promise.all([
    listFiscalYears(),
    getPublicFoundationSettings(),
    supabase
      .from("expense_categories")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  if (categoriesRes.error) {
    throw new Error("Gagal memuat kategori pengeluaran.");
  }

  const availableYears = fiscalYears.map((fy) => fy.year);
  if (availableYears.length === 0) {
    throw new Error("Belum ada tahun buku yang tersedia.");
  }

  const year = selectPortalDisplayYear({
    fiscalYears,
    requestedYear,
    strictRequestedYear: options?.strictYear ?? false,
  });

  if (year === null) {
    throw new PortalYearNotFoundError(requestedYear ?? 0);
  }

  const catNameById = new Map(
    (categoriesRes.data ?? []).map((c) => [String(c.id), String(c.name)])
  );

  const rawExpenses = await fetchPaginatedRows<{
    id: string;
    expense_date: string;
    month: number;
    category_id: string;
    amount: number;
    recipient: string;
    description: string;
    receipt_path: string | null;
    is_receipt_public: boolean;
    is_historical_recap: boolean;
  }>(async (from, to) =>
    supabase
      .from("infaq_expenses")
      .select(
        "id, expense_date, month, category_id, amount, recipient, description, receipt_path, is_receipt_public, is_historical_recap"
      )
      .eq("year", year)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to)
  );

  let totalExpense = 0;
  const catStats = new Map<string, { count: number; total: number }>();

  const expenses: PortalExpenseItem[] = rawExpenses.map((row) => {
    const amount = Number(row.amount);
    const categoryName = catNameById.get(String(row.category_id)) ?? "Lainnya";
    totalExpense += amount;

    const prev = catStats.get(categoryName) ?? { count: 0, total: 0 };
    prev.count += 1;
    prev.total += amount;
    catStats.set(categoryName, prev);

    return projectPortalExpenseItem(row, categoryName);
  });

  const categoryBreakdown: PortalCategorySummary[] = Array.from(
    catStats.entries()
  )
    .map(([categoryName, st]) => ({
      categoryName,
      transactionCount: st.count,
      totalAmount: st.total,
      percentage: totalExpense > 0 ? (st.total / totalExpense) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    year,
    availableYears,
    foundationName: settings.foundationName,
    totalExpense,
    transactionCount: expenses.length,
    categoryBreakdown,
    expenses,
  };
}
