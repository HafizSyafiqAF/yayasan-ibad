import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  fetchPaginatedRows,
  getYearlyLedger,
  listFiscalYears,
} from "@/lib/data/ledger";
import {
  getAdminAccountProfiles,
  type AdminAccountProfile,
} from "@/lib/auth/admin-usernames";

export interface AdminCategorySummary {
  id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  usage_count: number;
}

export interface AdminFiscalYearSummary {
  year: number;
  opening_balance: number;
  closing_balance: number;
  total_income: number;
  total_expense: number;
  is_opening_locked: boolean;
  is_closed: boolean;
  notes: string;
}

export interface AdminSettingsPayload {
  foundation_name: string;
  chairperson_name: string;
  treasurer_name: string;
  family_pin_version: string;
  admin_accounts: AdminAccountProfile[];
  categories: AdminCategorySummary[];
  fiscal_years: AdminFiscalYearSummary[];
}

export interface AuditLogRecord {
  id: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  created_at: string;
}

/**
 * Loads Admin Settings view data. Explicitly allowlists app_settings keys
 * so `family_pin_hash` is never selected or sent to the browser.
 */
export async function getAdminSettingsData(): Promise<AdminSettingsPayload> {
  const supabase = createSupabaseAdminClient();

  const [settingsRes, categoriesRes, fiscalYears, expenseCatRefs, adminAccounts] =
    await Promise.all([
      supabase
        .from("app_settings")
        .select("key, value")
        .in("key", [
          "foundation_name",
          "chairperson_name",
          "treasurer_name",
          "family_pin_version",
        ]),
      supabase
        .from("expense_categories")
        .select("id, name, is_active, sort_order")
        .order("sort_order", { ascending: true }),
      listFiscalYears(),
      fetchPaginatedRows<{
        year: number;
        month: number;
        category_id: string;
        amount: number;
      }>(async (from, to) =>
        supabase
          .from("infaq_expenses")
          .select("year, month, category_id, amount")
          .range(from, to)
      ),
      getAdminAccountProfiles(),
    ]);

  if (settingsRes.error) {
    throw new Error("Gagal memuat pengaturan yayasan.");
  }
  if (categoriesRes.error) {
    throw new Error("Gagal memuat kategori pengeluaran.");
  }

  const settingMap = new Map(
    (settingsRes.data ?? []).map((r) => [String(r.key), String(r.value)])
  );

  const usageByCat = new Map<string, number>();
  const expensesByYear = new Map<number, Array<{ month: number; amount: number }>>();
  for (const row of expenseCatRefs) {
    const id = String(row.category_id);
    usageByCat.set(id, (usageByCat.get(id) ?? 0) + 1);

    const yr = Number(row.year);
    let arr = expensesByYear.get(yr);
    if (!arr) {
      arr = [];
      expensesByYear.set(yr, arr);
    }
    arr.push({ month: Number(row.month), amount: Number(row.amount) });
  }

  const categories: AdminCategorySummary[] = (categoriesRes.data ?? []).map(
    (c) => ({
      id: String(c.id),
      name: String(c.name),
      is_active: Boolean(c.is_active),
      sort_order: Number(c.sort_order),
      usage_count: usageByCat.get(String(c.id)) ?? 0,
    })
  );

  const ledgerSummaries = await Promise.all(
    fiscalYears.map(async (fy) => {
      const { ledger } = await getYearlyLedger(fy.year, {
        preloadedFiscalYear: fy,
        preloadedExpenses: expensesByYear.get(fy.year) ?? [],
      });
      return {
        year: fy.year,
        opening_balance: ledger.openingBalance,
        closing_balance: ledger.closingBalance,
        total_income: ledger.totalIncome,
        total_expense: ledger.totalExpense,
        is_opening_locked: fy.is_opening_locked,
        is_closed: fy.is_closed,
        notes: fy.notes,
      };
    })
  );

  return {
    foundation_name:
      settingMap.get("foundation_name") ?? "Yayasan Ibad el Rahman",
    chairperson_name:
      settingMap.get("chairperson_name") ?? "Hj. Lisda Novita Zahara Lu'lu",
    treasurer_name: settingMap.get("treasurer_name") ?? "Hj. Dani Rosdiani",
    family_pin_version: settingMap.get("family_pin_version") ?? "1",
    admin_accounts: adminAccounts,
    categories,
    fiscal_years: ledgerSummaries,
  };
}

export async function getAdminAuditLogs(limit = 200): Promise<AuditLogRecord[]> {
  const supabase = createSupabaseAdminClient();
  const safeLimit = Math.max(1, Math.min(500, Math.round(limit)));
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, actor_email, action, entity_type, entity_id, summary, created_at")
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw new Error("Gagal memuat log audit.");
  }

  return (data ?? []).map((row) => ({
    id: String(row.id),
    actor_email: String(row.actor_email ?? ""),
    action: String(row.action ?? ""),
    entity_type: String(row.entity_type ?? ""),
    entity_id: String(row.entity_id ?? ""),
    summary: String(row.summary ?? ""),
    created_at: String(row.created_at ?? ""),
  }));
}
