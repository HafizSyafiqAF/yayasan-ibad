import { MONTHS_ID, type MonthlyLedgerRow } from "./finance";

export interface PortalFiscalYearOption {
  year: number;
  is_closed: boolean;
}

export interface PortalMonthlyRow {
  month: number;
  monthLabel: string;
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  hasActivity: boolean;
  expenseSummary: string;
}

export interface PortalExpenseItem {
  id: string;
  expense_date: string;
  month: number;
  category_name: string;
  amount: number;
  recipient: string;
  description: string;
  has_public_receipt: boolean;
  is_historical_recap: boolean;
}

/**
 * Selects the fiscal year to display in Portal Keluarga.
 * When `strictRequestedYear` is true (API routes), returns `null` if an explicit
 * `requestedYear` does not exist in `fiscalYears`.
 */
export function selectPortalDisplayYear(params: {
  fiscalYears: PortalFiscalYearOption[];
  requestedYear?: number;
  currentYear?: number;
  strictRequestedYear?: boolean;
}): number | null {
  const {
    fiscalYears,
    requestedYear,
    currentYear = new Date().getFullYear(),
    strictRequestedYear = false,
  } = params;

  if (fiscalYears.length === 0) return null;

  const available = fiscalYears.map((fy) => fy.year);

  if (requestedYear !== undefined) {
    if (available.includes(requestedYear)) {
      return requestedYear;
    }
    if (strictRequestedYear) {
      return null;
    }
  }

  const currentOpen = fiscalYears.find(
    (fy) => fy.year === currentYear && !fy.is_closed
  );
  if (currentOpen) {
    return currentOpen.year;
  }

  const firstOpen = fiscalYears.find((fy) => !fy.is_closed);
  if (firstOpen) {
    return firstOpen.year;
  }

  return available[available.length - 1];
}

/**
 * Privacy-safe projection of a monthly ledger row for Portal Keluarga.
 * Explicitly strips `detailIncome`, `historicalIncome`, and `incomeSource`.
 */
export function projectPortalMonthlyRow(
  row: MonthlyLedgerRow,
  expenseCategories: string[]
): PortalMonthlyRow {
  return {
    month: row.month,
    monthLabel: row.monthLabel,
    openingBalance: row.openingBalance,
    income: row.income,
    expense: row.expense,
    closingBalance: row.closingBalance,
    hasActivity: row.hasActivity,
    expenseSummary:
      expenseCategories.length > 0
        ? `Pengeluaran ${expenseCategories.join(", ")}`
        : "",
  };
}

/**
 * Privacy-safe projection of an expense database record for Portal Keluarga.
 * Explicitly strips `receipt_path`, `created_by`, and any internal fields.
 */
export function projectPortalExpenseItem(
  row: {
    id: string;
    expense_date: string;
    month: number;
    amount: number;
    recipient?: string | null;
    description?: string | null;
    receipt_path?: string | null;
    is_receipt_public?: boolean | null;
    is_historical_recap?: boolean | null;
    created_by?: string | null;
  },
  categoryName: string
): PortalExpenseItem {
  return {
    id: String(row.id),
    expense_date: String(row.expense_date),
    month: Number(row.month),
    category_name: categoryName,
    amount: Number(row.amount),
    recipient: String(row.recipient ?? ""),
    description: String(row.description ?? ""),
    has_public_receipt: Boolean(row.receipt_path && row.is_receipt_public),
    is_historical_recap: Boolean(row.is_historical_recap),
  };
}

/**
 * Formats Y-axis numbers cleanly in Indonesian units without trailing ",0".
 */
export function formatAxisCompact(value: number): string {
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const jt = value / 1_000_000;
    const formatted = jt.toFixed(1).replace(/\.0$/, "").replace(".", ",");
    return `${formatted} jt`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return String(Math.round(value));
}

export function getMonthFullLabel(month: number, year: number): string {
  const name = MONTHS_ID[month - 1] ?? `Bulan ${month}`;
  return `${name} ${year}`;
}
