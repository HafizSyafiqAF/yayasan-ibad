import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { listMembersWithBranches } from "@/lib/data/members";
import {
  fetchPaginatedRows,
  listFiscalYears,
  type FiscalYearRecord,
} from "@/lib/data/ledger";
import type { MemberRecord } from "@/lib/domain/member";

export interface IncomeRecord {
  id: string;
  member_id: string;
  year: number;
  month: number;
  amount: number;
  paid_at: string | null;
  note: string;
  receipt_path: string | null;
}

export interface MonthlyOverrideRecord {
  month: number;
  historical_amount: number;
  use_override: boolean;
  note: string;
}

export interface AdminIncomesPayload {
  year: number;
  fiscalYear: FiscalYearRecord;
  fiscalYears: FiscalYearRecord[];
  members: MemberRecord[];
  incomes: IncomeRecord[];
  prevDecIncomes: Array<{ member_id: string; amount: number }>;
  overrides: MonthlyOverrideRecord[];
}

export async function getAdminIncomesData(
  requestedYear?: number
): Promise<AdminIncomesPayload> {
  const supabase = createSupabaseAdminClient();
  const [fiscalYears, membersData] = await Promise.all([
    listFiscalYears(),
    listMembersWithBranches(),
  ]);

  if (fiscalYears.length === 0) {
    throw new Error("Belum ada tahun buku yang terdaftar di database.");
  }

  const defaultYear =
    fiscalYears.find((fy) => !fy.is_closed)?.year ??
    fiscalYears[fiscalYears.length - 1].year;
  const fiscalYear =
    fiscalYears.find((fy) => fy.year === requestedYear) ??
    fiscalYears.find((fy) => fy.year === defaultYear) ??
    fiscalYears[fiscalYears.length - 1];
  const year = fiscalYear.year;

  const [incomesRows, prevDecRes, overridesRes] = await Promise.all([
    fetchPaginatedRows<Record<string, unknown>>(async (from, to) =>
      supabase
        .from("infaq_incomes")
        .select("id, member_id, year, month, amount, paid_at, note, receipt_path")
        .eq("year", year)
        .range(from, to)
    ),
    supabase
      .from("infaq_incomes")
      .select("member_id, amount")
      .eq("year", year - 1)
      .eq("month", 12)
      .range(0, 999),
    supabase
      .from("monthly_income_overrides")
      .select("month, historical_amount, use_override, note")
      .eq("year", year)
      .order("month", { ascending: true }),
  ]);

  if (overridesRes.error) {
    throw new Error("Gagal memuat data rekap historis.");
  }

  const incomes: IncomeRecord[] = incomesRows.map((row) => ({
    id: String(row.id),
    member_id: String(row.member_id),
    year: Number(row.year),
    month: Number(row.month),
    amount: Number(row.amount),
    paid_at: row.paid_at ? String(row.paid_at) : null,
    note: String(row.note ?? ""),
    receipt_path: row.receipt_path ? String(row.receipt_path) : null,
  }));

  const prevDecIncomes = (prevDecRes.data ?? []).map((row) => ({
    member_id: String(row.member_id),
    amount: Number(row.amount),
  }));

  const overrides: MonthlyOverrideRecord[] = (overridesRes.data ?? []).map(
    (row) => ({
      month: Number(row.month),
      historical_amount: Number(row.historical_amount),
      use_override: Boolean(row.use_override),
      note: String(row.note ?? ""),
    })
  );

  return {
    year,
    fiscalYear,
    fiscalYears,
    members: membersData.members,
    incomes,
    prevDecIncomes,
    overrides,
  };
}
