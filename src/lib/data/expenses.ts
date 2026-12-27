import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  fetchPaginatedRows,
  listFiscalYears,
  type FiscalYearRecord,
} from "@/lib/data/ledger";

export interface ExpenseCategoryRecord {
  id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
}

export interface ExpenseRecord {
  id: string;
  expense_date: string;
  year: number;
  month: number;
  category_id: string;
  category_name: string;
  amount: number;
  recipient: string;
  description: string;
  receipt_path: string | null;
  is_receipt_public: boolean;
  is_historical_recap: boolean;
}

export interface AdminExpensesPayload {
  year: number;
  fiscalYear: FiscalYearRecord;
  fiscalYears: FiscalYearRecord[];
  categories: ExpenseCategoryRecord[];
  expenses: ExpenseRecord[];
}

export async function getAdminExpensesData(
  requestedYear?: number
): Promise<AdminExpensesPayload> {
  const supabase = createSupabaseAdminClient();
  const [fiscalYears, categoriesRes] = await Promise.all([
    listFiscalYears(),
    supabase
      .from("expense_categories")
      .select("id, name, is_active, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  if (fiscalYears.length === 0) {
    throw new Error("Belum ada tahun buku yang terdaftar di database.");
  }
  if (categoriesRes.error) {
    throw new Error("Gagal memuat daftar kategori pengeluaran.");
  }

  const defaultYear =
    fiscalYears.find((fy) => !fy.is_closed)?.year ??
    fiscalYears[fiscalYears.length - 1].year;
  const fiscalYear =
    fiscalYears.find((fy) => fy.year === requestedYear) ??
    fiscalYears.find((fy) => fy.year === defaultYear) ??
    fiscalYears[fiscalYears.length - 1];
  const year = fiscalYear.year;

  const expRows = await fetchPaginatedRows<Record<string, unknown>>(
    async (from, to) =>
      supabase
        .from("infaq_expenses")
        .select(
          "id, expense_date, year, month, category_id, amount, recipient, description, receipt_path, is_receipt_public, is_historical_recap"
        )
        .eq("year", year)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, to)
  );

  const categories: ExpenseCategoryRecord[] = (categoriesRes.data ?? []).map(
    (c) => ({
      id: String(c.id),
      name: String(c.name),
      is_active: Boolean(c.is_active),
      sort_order: Number(c.sort_order),
    })
  );
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const expenses: ExpenseRecord[] = (expRows ?? []).map((row) => ({
    id: String(row.id),
    expense_date: String(row.expense_date),
    year: Number(row.year),
    month: Number(row.month),
    category_id: String(row.category_id),
    category_name: catNameById.get(String(row.category_id)) ?? "-",
    amount: Number(row.amount),
    recipient: String(row.recipient ?? ""),
    description: String(row.description ?? ""),
    receipt_path: row.receipt_path ? String(row.receipt_path) : null,
    is_receipt_public: Boolean(row.is_receipt_public),
    is_historical_recap: Boolean(row.is_historical_recap),
  }));

  return {
    year,
    fiscalYear,
    fiscalYears,
    categories,
    expenses,
  };
}
