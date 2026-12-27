import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentAdmin, getPortalAccess } from "@/lib/auth/guards";
import {
  getPortalBalanceData,
  getPortalExpensesData,
} from "@/lib/data/portal";
import { formatNumberId, formatRupiah, MONTHS_ID } from "@/lib/domain/finance";
import { formatShortDateId } from "@/lib/domain/member";
import { getPeriodSubtitle } from "@/lib/export/whatsapp";
import { SetupNotice } from "@/components/setup-notice";
import { PrintReportToolbar } from "@/components/print-report-toolbar";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cetak Laporan PDF",
};

function formatPrintedDateId(): string {
  const now = new Date();
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);
}

export default async function PrintReportPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; view?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    const access = await getPortalAccess();
    redirect(access.isAuthorized ? "/" : "/masuk");
  }

  const sp = await searchParams;
  const requestedYear =
    sp.year && /^\d{4}$/.test(sp.year) ? Number(sp.year) : undefined;
  const view: "balance" | "expenses" =
    sp.view === "expenses" ? "expenses" : "balance";

  const [balance, expensesData] = await Promise.all([
    getPortalBalanceData(requestedYear),
    getPortalExpensesData(requestedYear),
  ]);

  const printedDate = formatPrintedDateId();
  const periodSubtitle = getPeriodSubtitle(balance.year, balance.months);
  const chronologicalExpenses = [...expensesData.expenses].sort((a, b) =>
    a.expense_date.localeCompare(b.expense_date)
  );
  const lastActiveMonth = balance.months.reduce(
    (max, m) => (m.hasActivity ? m.month : max),
    0
  );

  return (
    <div className="mx-auto w-full max-w-[1060px] px-4 py-6 print:max-w-none print:p-0">
      <PrintReportToolbar year={balance.year} view={view} />

      <article className="rounded-lg border border-hairline bg-surface p-6 sm:p-8 print:rounded-none print:border-0 print:p-0">
        {/* Official Letterhead */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-brand pb-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.08em] text-brand uppercase">
              {balance.foundationName}
            </p>
            <h1 className="mt-0.5 font-serif text-2xl font-semibold text-ink">
              {view === "balance"
                ? `Laporan Balance Infaq Tahun Buku ${balance.year}`
                : `Daftar Pengeluaran Infaq Tahun Buku ${balance.year}`}
            </h1>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {periodSubtitle} · Satuan: Rupiah
            </p>
          </div>
          <p className="text-xs text-ink-muted">Dicetak: {printedDate}</p>
        </header>

        {view === "balance" ? (
          <>
            {/* Compact 5-Column KPI Strip */}
            <section className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded border border-hairline bg-hairline text-xs sm:grid-cols-5 print:grid-cols-5">
              <div className="bg-surface px-3 py-2.5">
                <p className="text-[10px] font-semibold text-ink-muted uppercase">
                  Saldo Awal {balance.year}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-secondary">
                  {formatRupiah(balance.openingBalance)}
                </p>
              </div>
              <div className="bg-surface px-3 py-2.5">
                <p className="text-[10px] font-semibold text-ink-muted uppercase">
                  Total Pemasukan
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-brand">
                  {formatRupiah(balance.totalIncome)}
                </p>
              </div>
              <div className="bg-surface px-3 py-2.5">
                <p className="text-[10px] font-semibold text-ink-muted uppercase">
                  Total Pengeluaran
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-expense">
                  {formatRupiah(balance.totalExpense)}
                </p>
              </div>
              <div className="bg-surface px-3 py-2.5">
                <p className="text-[10px] font-semibold text-ink-muted uppercase">
                  Perubahan Bersih
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-brand">
                  {balance.netChange > 0
                    ? `+${formatRupiah(balance.netChange)}`
                    : formatRupiah(balance.netChange)}
                </p>
              </div>
              <div className="bg-brand-soft px-3 py-2.5">
                <p className="text-[10px] font-semibold text-brand uppercase">
                  Saldo Akhir
                </p>
                <p className="mt-1 font-mono text-sm font-bold tabular-nums text-ink">
                  {formatRupiah(balance.closingBalance)}
                </p>
              </div>
            </section>

            {/* 12-Month Accounting Table */}
            <div className="mt-4 overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-brand text-white">
                  <th className="border border-brand px-2.5 py-2 text-center">
                    No
                  </th>
                  <th className="border border-brand px-2.5 py-2">Bulan</th>
                  <th className="border border-brand px-2.5 py-2 text-right">
                    Saldo Awal
                  </th>
                  <th className="border border-brand px-2.5 py-2 text-right">
                    Pemasukan
                  </th>
                  <th className="border border-brand px-2.5 py-2 text-right">
                    Pengeluaran
                  </th>
                  <th className="border border-brand px-2.5 py-2 text-right">
                    Saldo Akhir
                  </th>
                  <th className="border border-brand px-2.5 py-2">
                    Keterangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {balance.months.map((m, idx) => (
                  <tr
                    key={m.month}
                    className={idx % 2 === 1 ? "bg-canvas" : "bg-surface"}
                  >
                    <td className="border border-hairline px-2.5 py-1.5 text-center font-mono tabular-nums text-ink-muted">
                      {m.month}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 font-medium text-ink">
                      {MONTHS_ID[m.month - 1]}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 text-right font-mono tabular-nums text-ink-secondary">
                      {m.hasActivity || m.month === 1
                        ? formatNumberId(m.openingBalance)
                        : "-"}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 text-right font-mono tabular-nums text-ink">
                      {m.income > 0 ? formatNumberId(m.income) : "-"}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 text-right font-mono tabular-nums text-expense">
                      {m.expense > 0 ? formatNumberId(m.expense) : "-"}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums text-ink">
                      {m.hasActivity ? formatNumberId(m.closingBalance) : "-"}
                    </td>
                    <td className="border border-hairline px-2.5 py-1.5 text-[11px] text-ink-secondary">
                      {m.expenseSummary ||
                        (m.hasActivity
                          ? ""
                          : balance.isClosed ||
                              (lastActiveMonth > 0 && m.month < lastActiveMonth)
                            ? "Tidak ada transaksi"
                            : "Belum berjalan")}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand bg-subtle font-semibold text-ink">
                  <td colSpan={2} className="border border-hairline px-2.5 py-2">
                    TOTAL {balance.year}
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-right font-mono tabular-nums">
                    {formatNumberId(balance.openingBalance)}
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-right font-mono tabular-nums text-brand">
                    {formatNumberId(balance.totalIncome)}
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-right font-mono tabular-nums text-expense">
                    {formatNumberId(balance.totalExpense)}
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-right font-mono tabular-nums">
                    {formatNumberId(balance.closingBalance)}
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-[11px] font-normal text-ink-secondary">
                    Rekap resmi keluarga
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          </>
        ) : (
          <>
            {/* Expense Category Summary */}
            {expensesData.categoryBreakdown.length > 0 && (
              <section className="mt-4 flex flex-wrap gap-3">
                {expensesData.categoryBreakdown.map((cat) => (
                  <div
                    key={cat.categoryName}
                    className="rounded border border-hairline bg-canvas px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-ink">
                      {cat.categoryName}:{" "}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-expense">
                      {formatRupiah(cat.totalAmount)}
                    </span>{" "}
                    <span className="text-ink-muted">
                      ({cat.transactionCount}x, {cat.percentage.toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </section>
            )}

            {/* Expenses Register Table */}
            <div className="mt-4 overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-brand text-white">
                  <th className="border border-brand px-2.5 py-2 text-center">
                    No
                  </th>
                  <th className="border border-brand px-2.5 py-2">Tanggal</th>
                  <th className="border border-brand px-2.5 py-2">Kategori</th>
                  <th className="border border-brand px-2.5 py-2">
                    Penerima / Tujuan
                  </th>
                  <th className="border border-brand px-2.5 py-2">Keterangan</th>
                  <th className="border border-brand px-2.5 py-2 text-right">
                    Nominal (Rp)
                  </th>
                </tr>
              </thead>
              <tbody>
                {chronologicalExpenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="border border-hairline px-3 py-6 text-center text-ink-muted"
                    >
                      Belum ada pengeluaran tercatat pada tahun {balance.year}.
                    </td>
                  </tr>
                ) : (
                  chronologicalExpenses.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={idx % 2 === 1 ? "bg-canvas" : "bg-surface"}
                    >
                      <td className="border border-hairline px-2.5 py-1.5 text-center font-mono tabular-nums text-ink-muted">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap border border-hairline px-2.5 py-1.5 tabular-nums text-ink-secondary">
                        {formatShortDateId(item.expense_date)}
                      </td>
                      <td className="whitespace-nowrap border border-hairline px-2.5 py-1.5 font-medium text-expense">
                        {item.category_name}
                      </td>
                      <td className="border border-hairline px-2.5 py-1.5 font-medium text-ink">
                        {item.recipient}
                      </td>
                      <td className="border border-hairline px-2.5 py-1.5 text-ink-secondary">
                        {item.description || "-"}
                      </td>
                      <td className="whitespace-nowrap border border-hairline px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums text-ink">
                        {formatNumberId(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand bg-subtle font-semibold text-ink">
                  <td colSpan={5} className="border border-hairline px-2.5 py-2">
                    TOTAL PENGELUARAN {balance.year} ({chronologicalExpenses.length}{" "}
                    transaksi)
                  </td>
                  <td className="border border-hairline px-2.5 py-2 text-right font-mono tabular-nums text-expense">
                    {formatRupiah(expensesData.totalExpense)}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          </>
        )}

        {/* Official Two-Column Signature Block */}
        <footer className="mt-8 grid grid-cols-2 gap-8 pt-2 text-center text-xs break-inside-avoid">
          <div>
            <p className="text-ink-secondary">Mengetahui,</p>
            <p className="font-medium text-ink">Ketua {balance.foundationName}</p>
            <div className="h-14" />
            <p className="font-semibold text-ink underline underline-offset-4">
              {balance.chairpersonName}
            </p>
          </div>
          <div>
            <p className="text-ink-secondary">Dibuat oleh,</p>
            <p className="font-medium text-ink">
              Bendahara {balance.foundationName}
            </p>
            <div className="h-14" />
            <p className="font-semibold text-ink underline underline-offset-4">
              {balance.treasurerName}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
