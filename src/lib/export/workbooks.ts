import { MONTHS_ID, MONTHS_SHORT_ID } from "../domain/finance";
import {
  calculateMemberAge,
  formatShortDateId,
  MEMBER_STATUS_LABEL,
  type MemberRecord,
} from "../domain/member";
import type { PortalExpenseItem, PortalMonthlyRow } from "../domain/portal";
import {
  buildXlsxWorkbook,
  colLetter,
  type XlsxRowInput,
  type XlsxSheetInput,
} from "./xlsx-builder";

export interface BalanceSheetSource {
  year: number;
  foundationName: string;
  chairpersonName: string;
  treasurerName: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  months: PortalMonthlyRow[];
}

export interface AdminIncomeMatrixSource {
  year: number;
  members: MemberRecord[];
  incomes: Array<{ member_id: string; month: number; amount: number }>;
  overrides: Array<{
    month: number;
    historical_amount: number;
    use_override: boolean;
  }>;
}

function buildBalanceSheet(src: BalanceSheetSource): XlsxSheetInput {
  const rows: XlsxRowInput[] = [
    {
      height: 28,
      cells: [
        {
          type: "string",
          value: `LAPORAN BALANCE INFAQ ${src.year} | ${src.foundationName.toUpperCase()}`,
          style: 1,
        },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
      ],
    },
    {
      height: 20,
      cells: [
        {
          type: "string",
          value: `Satuan: Rupiah | Bendahara: ${src.treasurerName} | Ketua: ${src.chairpersonName}`,
          style: 2,
        },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
      ],
    },
    { height: 10, cells: [{ type: "empty" }] },
    {
      height: 26,
      cells: [
        { type: "string", value: "No", style: 3 },
        { type: "string", value: "Bulan", style: 3 },
        { type: "string", value: "Saldo Awal", style: 4 },
        { type: "string", value: "Pemasukan", style: 4 },
        { type: "string", value: "Pengeluaran", style: 4 },
        { type: "string", value: "Saldo Akhir", style: 4 },
        { type: "string", value: "Keterangan", style: 3 },
      ],
    },
  ];

  // Rows 5..16 = Jan..Dec
  src.months.forEach((m, idx) => {
    const r = 5 + idx;
    const zebra = idx % 2 === 1;
    const numStyle = zebra ? 8 : 7;
    const expStyle = zebra ? 14 : 13;
    const textStyle = zebra ? 6 : 5;
    const centerStyle = zebra ? 12 : 11;

    rows.push({
      height: 22,
      cells: [
        { type: "number", value: m.month, style: centerStyle },
        { type: "string", value: MONTHS_ID[m.month - 1], style: textStyle },
        idx === 0
          ? { type: "number", value: src.openingBalance, style: numStyle }
          : {
              type: "formula",
              formula: `F${r - 1}`,
              cachedValue: m.openingBalance,
              style: numStyle,
            },
        { type: "number", value: m.income, style: numStyle },
        { type: "number", value: m.expense, style: expStyle },
        {
          type: "formula",
          formula: `C${r}+D${r}-E${r}`,
          cachedValue: m.closingBalance,
          style: numStyle,
        },
        {
          type: "string",
          value: m.expenseSummary || (m.hasActivity ? "" : "-"),
          style: textStyle,
        },
      ],
    });
  });

  // Row 17 = Total
  rows.push({
    height: 25,
    cells: [
      { type: "string", value: `TOTAL ${src.year}`, style: 9 },
      { type: "empty", style: 9 },
      { type: "formula", formula: "C5", cachedValue: src.openingBalance, style: 10 },
      {
        type: "formula",
        formula: "SUM(D5:D16)",
        cachedValue: src.totalIncome,
        style: 10,
      },
      {
        type: "formula",
        formula: "SUM(E5:E16)",
        cachedValue: src.totalExpense,
        style: 10,
      },
      {
        type: "formula",
        formula: "C17+D17-E17",
        cachedValue: src.closingBalance,
        style: 10,
      },
      { type: "string", value: "Satuan Rupiah", style: 9 },
    ],
  });

  // Signature block rows
  rows.push(
    { height: 14, cells: [{ type: "empty" }] },
    {
      height: 20,
      cells: [
        { type: "empty" },
        { type: "string", value: "Mengetahui, Ketua Yayasan", style: 2 },
        { type: "empty" },
        { type: "empty" },
        { type: "string", value: "Dibuat oleh, Bendahara", style: 2 },
      ],
    },
    { height: 30, cells: [{ type: "empty" }] },
    {
      height: 20,
      cells: [
        { type: "empty" },
        { type: "string", value: src.chairpersonName, style: 15 },
        { type: "empty" },
        { type: "empty" },
        { type: "string", value: src.treasurerName, style: 15 },
      ],
    }
  );

  return {
    name: "Balance Infaq",
    colWidths: [6, 16, 18, 18, 18, 18, 34],
    freezeRow: 4,
    landscape: true,
    merges: ["A1:G1", "A2:G2", "A17:B17"],
    rows,
  };
}

function buildExpensesSheet(
  year: number,
  foundationName: string,
  expenses: PortalExpenseItem[]
): XlsxSheetInput {
  const ordered = [...expenses].sort((a, b) =>
    a.expense_date.localeCompare(b.expense_date)
  );
  const totalAmount = ordered.reduce((sum, e) => sum + e.amount, 0);

  const rows: XlsxRowInput[] = [
    {
      height: 28,
      cells: [
        {
          type: "string",
          value: `DAFTAR PENGELUARAN INFAQ ${year} | ${foundationName.toUpperCase()}`,
          style: 1,
        },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
      ],
    },
    {
      height: 20,
      cells: [
        {
          type: "string",
          value: `Total ${ordered.length} transaksi pengeluaran tahun buku ${year}`,
          style: 2,
        },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
        { type: "empty" },
      ],
    },
    { height: 10, cells: [{ type: "empty" }] },
    {
      height: 26,
      cells: [
        { type: "string", value: "No", style: 3 },
        { type: "string", value: "Tanggal", style: 3 },
        { type: "string", value: "Kategori", style: 3 },
        { type: "string", value: "Penerima / Tujuan", style: 3 },
        { type: "string", value: "Keterangan", style: 3 },
        { type: "string", value: "Nominal (Rp)", style: 4 },
      ],
    },
  ];

  ordered.forEach((item, idx) => {
    const zebra = idx % 2 === 1;
    const textStyle = zebra ? 6 : 5;
    const centerStyle = zebra ? 12 : 11;
    const expStyle = zebra ? 14 : 13;

    rows.push({
      height: 22,
      cells: [
        { type: "number", value: idx + 1, style: centerStyle },
        {
          type: "string",
          value: formatShortDateId(item.expense_date),
          style: centerStyle,
        },
        { type: "string", value: item.category_name, style: textStyle },
        { type: "string", value: item.recipient, style: textStyle },
        { type: "string", value: item.description || "-", style: textStyle },
        { type: "number", value: item.amount, style: expStyle },
      ],
    });
  });

  const lastDataRow = 4 + ordered.length;
  const totalRow = lastDataRow + 1;
  rows.push({
    height: 25,
    cells: [
      { type: "string", value: `TOTAL PENGELUARAN ${year}`, style: 9 },
      { type: "empty", style: 9 },
      { type: "empty", style: 9 },
      { type: "empty", style: 9 },
      { type: "empty", style: 9 },
      ordered.length > 0
        ? {
            type: "formula",
            formula: `SUM(F5:F${lastDataRow})`,
            cachedValue: totalAmount,
            style: 10,
          }
        : { type: "number", value: 0, style: 10 },
    ],
  });

  return {
    name: "Out Infaq",
    colWidths: [6, 15, 22, 30, 36, 18],
    freezeRow: 4,
    landscape: true,
    merges: ["A1:F1", "A2:F2", `A${totalRow}:E${totalRow}`],
    rows,
  };
}

function buildAdminIncomeMatrixSheet(
  foundationName: string,
  src: AdminIncomeMatrixSource
): XlsxSheetInput {
  const incomeMap = new Map<string, number>();
  for (const row of src.incomes) {
    incomeMap.set(`${row.member_id}:${row.month}`, row.amount);
  }
  const overrideByMonth = new Map(src.overrides.map((o) => [o.month, o]));

  const rows: XlsxRowInput[] = [
    {
      height: 28,
      cells: [
        {
          type: "string",
          value: `RINCIAN PEMASUKAN INFAQ ${src.year} (INTERNAL PENGURUS) | ${foundationName.toUpperCase()}`,
          style: 1,
        },
      ],
    },
    {
      height: 20,
      cells: [
        {
          type: "string",
          value:
            "Dokumen rahasia internal Bendahara & Ketua. Tidak untuk dibagikan ke grup keluarga.",
          style: 2,
        },
      ],
    },
    { height: 10, cells: [{ type: "empty" }] },
    {
      height: 26,
      cells: [
        { type: "string", value: "No", style: 3 },
        { type: "string", value: "Nama Anggota", style: 3 },
        { type: "string", value: "Status", style: 3 },
        ...MONTHS_SHORT_ID.map((m) => ({
          type: "string" as const,
          value: m,
          style: 4 as const,
        })),
        { type: "string", value: "Total", style: 4 },
      ],
    },
  ];

  const colTotals = Array.from({ length: 12 }, () => 0);

  src.members.forEach((member, idx) => {
    const r = 5 + idx;
    const zebra = idx % 2 === 1;
    const textStyle = zebra ? 6 : 5;
    const centerStyle = zebra ? 12 : 11;
    const numStyle = zebra ? 8 : 7;

    let rowSum = 0;
    const monthCells = Array.from({ length: 12 }, (_, mIdx) => {
      const val = incomeMap.get(`${member.id}:${mIdx + 1}`) ?? 0;
      rowSum += val;
      colTotals[mIdx] += val;
      return { type: "number" as const, value: val, style: numStyle as 7 | 8 };
    });

    rows.push({
      height: 21,
      cells: [
        { type: "number", value: member.member_number, style: centerStyle },
        { type: "string", value: member.full_name, style: textStyle },
        {
          type: "string",
          value: MEMBER_STATUS_LABEL[member.status],
          style: centerStyle,
        },
        ...monthCells,
        {
          type: "formula",
          formula: `SUM(D${r}:O${r})`,
          cachedValue: rowSum,
          style: numStyle,
        },
      ],
    });
  });

  const lastMemberRow = 4 + src.members.length;
  const detailTotalRow = lastMemberRow + 1;
  const grandDetailTotal = colTotals.reduce((a, b) => a + b, 0);

  rows.push({
    height: 25,
    cells: [
      { type: "string", value: "TOTAL RINCIAN DONATUR", style: 9 },
      { type: "empty", style: 9 },
      { type: "empty", style: 9 },
      ...colTotals.map((total, mIdx) => {
        const col = colLetter(4 + mIdx);
        return src.members.length > 0
          ? {
              type: "formula" as const,
              formula: `SUM(${col}5:${col}${lastMemberRow})`,
              cachedValue: total,
              style: 10 as const,
            }
          : { type: "number" as const, value: 0, style: 10 as const };
      }),
      {
        type: "formula",
        formula: `SUM(D${detailTotalRow}:O${detailTotalRow})`,
        cachedValue: grandDetailTotal,
        style: 10,
      },
    ],
  });

  const hasActiveOverrides = src.overrides.some((o) => o.use_override);
  const merges = ["A1:P1", "A2:P2", `A${detailTotalRow}:C${detailTotalRow}`];

  if (hasActiveOverrides) {
    const ovRow = detailTotalRow + 1;
    let ovSum = 0;
    const ovCells = Array.from({ length: 12 }, (_, mIdx) => {
      const ov = overrideByMonth.get(mIdx + 1);
      const val = ov && ov.use_override ? ov.historical_amount : colTotals[mIdx];
      ovSum += val;
      return { type: "number" as const, value: val, style: 10 as const };
    });
    rows.push({
      height: 24,
      cells: [
        { type: "string", value: "TOTAL EFEKTIF (TERMASUK REKAP HISTORIS)", style: 9 },
        { type: "empty", style: 9 },
        { type: "empty", style: 9 },
        ...ovCells,
        {
          type: "formula",
          formula: `SUM(D${ovRow}:O${ovRow})`,
          cachedValue: ovSum,
          style: 10,
        },
      ],
    });
    merges.push(`A${ovRow}:C${ovRow}`);
  }

  return {
    name: "In Infaq",
    colWidths: [5, 26, 13, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 15],
    freezeRow: 4,
    freezeCol: 2,
    landscape: true,
    merges,
    rows,
  };
}

function buildAdminMembersSheet(
  foundationName: string,
  members: MemberRecord[]
): XlsxSheetInput {
  const rows: XlsxRowInput[] = [
    {
      height: 28,
      cells: [
        {
          type: "string",
          value: `DATA ANGGOTA KELUARGA | ${foundationName.toUpperCase()}`,
          style: 1,
        },
      ],
    },
    {
      height: 20,
      cells: [
        {
          type: "string",
          value: `Total ${members.length} anggota tercatat (Dokumen Internal Pengurus)`,
          style: 2,
        },
      ],
    },
    { height: 10, cells: [{ type: "empty" }] },
    {
      height: 26,
      cells: [
        { type: "string", value: "No", style: 3 },
        { type: "string", value: "Nama Lengkap", style: 3 },
        { type: "string", value: "Cabang Keluarga", style: 3 },
        { type: "string", value: "Generasi", style: 3 },
        { type: "string", value: "Status", style: 3 },
        { type: "string", value: "Tanggal Lahir", style: 3 },
        { type: "string", value: "Usia", style: 3 },
      ],
    },
  ];

  members.forEach((m, idx) => {
    const zebra = idx % 2 === 1;
    const textStyle = zebra ? 6 : 5;
    const centerStyle = zebra ? 12 : 11;
    const rawAge = calculateMemberAge(m.birth_date, m.status);
    const age =
      rawAge === "Alm." || rawAge === "-" ? rawAge : `${rawAge} th`;

    rows.push({
      height: 21,
      cells: [
        { type: "number", value: m.member_number, style: centerStyle },
        { type: "string", value: m.full_name, style: textStyle },
        { type: "string", value: m.branch_name, style: textStyle },
        { type: "string", value: `Gen ${m.generation}`, style: centerStyle },
        {
          type: "string",
          value: MEMBER_STATUS_LABEL[m.status],
          style: centerStyle,
        },
        {
          type: "string",
          value: m.birth_date ? formatShortDateId(m.birth_date) : "-",
          style: centerStyle,
        },
        { type: "string", value: age, style: centerStyle },
      ],
    });
  });

  return {
    name: "Data Anggota",
    colWidths: [6, 28, 22, 11, 14, 16, 10],
    freezeRow: 4,
    landscape: false,
    merges: ["A1:G1", "A2:G2"],
    rows,
  };
}

/**
 * Portal Keluarga Excel workbook: strictly 2 sheets (Balance Infaq + Out Infaq).
 * Never contains donor names or per-donor contributions.
 */
export function buildPortalExcelBuffer(params: {
  balance: BalanceSheetSource;
  expenses: PortalExpenseItem[];
}): Buffer {
  return buildXlsxWorkbook([
    buildBalanceSheet(params.balance),
    buildExpensesSheet(
      params.balance.year,
      params.balance.foundationName,
      params.expenses
    ),
  ]);
}

/**
 * Admin Excel workbook: complete 4 sheets (Balance Infaq, In Infaq, Out Infaq, Data Anggota).
 */
export function buildAdminExcelBuffer(params: {
  balance: BalanceSheetSource;
  expenses: PortalExpenseItem[];
  incomes: AdminIncomeMatrixSource;
}): Buffer {
  return buildXlsxWorkbook([
    buildBalanceSheet(params.balance),
    buildAdminIncomeMatrixSheet(params.balance.foundationName, params.incomes),
    buildExpensesSheet(
      params.balance.year,
      params.balance.foundationName,
      params.expenses
    ),
    buildAdminMembersSheet(params.balance.foundationName, params.incomes.members),
  ]);
}
