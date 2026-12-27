"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarBlank,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  formatNumberId,
  formatRupiah,
  MONTHS_ID,
  MONTHS_SHORT_ID,
} from "@/lib/domain/finance";
import type { PortalBalancePayload } from "@/lib/data/portal";
import { BalanceCharts } from "@/components/balance-charts";
import { PortalExportBar } from "@/components/portal-export-bar";

interface PortalBalanceViewProps {
  initialData: PortalBalancePayload;
  canExport?: boolean;
}

export function PortalBalanceView({
  initialData,
  canExport = false,
}: PortalBalanceViewProps) {
  const [data, setData] = useState<PortalBalancePayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleYearChange(targetYear: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/balance?year=${targetYear}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as PortalBalancePayload & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Gagal memuat laporan tahun terpilih.");
        return;
      }
      setData(json);
      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("year", String(json.year));
        window.history.replaceState(null, "", nextUrl.toString());
      }
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  const lastActiveMonth = data.months.reduce(
    (max, row) => (row.hasActivity ? row.month : max),
    0
  );

  const periodBadge =
    lastActiveMonth === 0
      ? `Tahun Buku ${data.year}`
      : lastActiveMonth === 12
        ? `Jan - Des ${data.year}`
        : `s.d. ${MONTHS_SHORT_ID[lastActiveMonth - 1]} ${data.year}`;

  const totalFlow = data.totalIncome + data.totalExpense;
  const incomeShare =
    totalFlow > 0 ? Math.round((data.totalIncome / totalFlow) * 100) : 0;
  const expenseShare = totalFlow > 0 ? 100 - incomeShare : 0;

  return (
    <div className="space-y-6">
      {/* Year Selector + Period Chip */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="portal-balance-year"
            className="text-sm font-semibold text-ink-secondary"
          >
            Tahun Buku
          </label>
          <select
            id="portal-balance-year"
            value={data.year}
            disabled={loading}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-border-strong bg-surface px-4 py-2 font-mono text-base font-bold text-ink focus:border-brand focus:outline-none"
          >
            {data.availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-soft px-3.5 text-sm font-semibold text-brand">
            <CalendarBlank size={17} weight="regular" aria-hidden="true" />
            <span>{loading ? "Memuat..." : periodBadge}</span>
          </span>
        </div>

        <Link
          href={`/pengeluaran?year=${data.year}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-subtle"
        >
          <span>Lihat Rincian Pengeluaran</span>
          <ArrowRight size={17} weight="regular" aria-hidden="true" />
        </Link>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#f5c2c2] bg-danger-soft px-4 py-3.5 text-sm font-medium text-danger"
        >
          <WarningCircle
            size={20}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      )}

      {/* Export & WhatsApp Distribution Bar (Admin only) */}
      {canExport && (
        <PortalExportBar year={data.year} view="balance" balanceData={data} />
      )}

      {/* MOBILE HERO: Two-Tier Deep Forest Pine Balance Card + 2-Col Summary (< lg) */}
      <section className="space-y-4 lg:hidden">
        <div className="overflow-hidden rounded-[20px] border border-hairline bg-surface shadow-xs">
          <div className="bg-brand px-5 py-6 text-white">
            <p className="text-sm font-semibold text-[#D3E4DA]">
              Saldo Akhir Kas · {periodBadge}
            </p>
            <p className="mt-2 font-mono text-[30px] leading-tight font-bold tabular-nums sm:text-4xl">
              {formatRupiah(data.closingBalance)}
            </p>
          </div>

          <div className="grid grid-cols-2 divide-x divide-hairline bg-surface">
            <div className="px-4 py-4">
              <p className="text-sm font-medium text-ink-muted">
                Saldo Awal {data.year}
              </p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-ink">
                {formatRupiah(data.openingBalance)}
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="text-sm font-medium text-ink-muted">
                Perubahan Bersih
              </p>
              <p
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  data.netChange >= 0 ? "text-inflow" : "text-danger"
                }`}
              >
                {data.netChange > 0
                  ? `+${formatRupiah(data.netChange)}`
                  : formatRupiah(data.netChange)}
              </p>
            </div>
          </div>
        </div>

        {/* 2-Column Compact Summary Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="card-editorial rounded-2xl p-4">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-inflow-soft text-inflow">
              <ArrowDownLeft size={20} weight="bold" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink-secondary">
              Total Pemasukan
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
              {formatRupiah(data.totalIncome)}
            </p>
          </div>

          <Link
            href={`/pengeluaran?year=${data.year}`}
            className="card-editorial block rounded-2xl p-4 transition-colors hover:border-border-strong"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-expense-soft text-expense">
              <ArrowUpRight size={20} weight="bold" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink-secondary">
              Total Pengeluaran
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-expense">
              {formatRupiah(data.totalExpense)}
            </p>
          </Link>
        </div>

        {/* Mobile Chart */}
        <BalanceCharts year={data.year} months={data.months} />
      </section>

      {/* DESKTOP ASYMMETRIC BENTO GRID (Raxon + Savexa inspired, lg+) */}
      <section
        aria-label={`Ringkasan Kas ${data.year}`}
        className="hidden gap-5 lg:grid lg:grid-cols-12"
      >
        {/* Left Column (7 cols): Hero Balance + Highlighted Bar Chart */}
        <div className="space-y-5 lg:col-span-7">
          <div className="card-editorial rounded-[20px] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink-secondary">
                  Saldo Akhir Kas ({periodBadge})
                </p>
                <p className="mt-2 font-mono text-[38px] leading-none font-bold tracking-[-0.02em] tabular-nums text-ink">
                  {formatRupiah(data.closingBalance)}
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums ${
                  data.netChange >= 0
                    ? "bg-inflow-soft text-inflow"
                    : "bg-danger-soft text-danger"
                }`}
              >
                {data.netChange > 0
                  ? `+${formatRupiah(data.netChange)} tahun ini`
                  : `${formatRupiah(data.netChange)} tahun ini`}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 text-sm">
              <p className="text-ink-secondary">
                Saldo Awal {data.year}:{" "}
                <strong className="font-mono font-bold tabular-nums text-ink">
                  {formatRupiah(data.openingBalance)}
                </strong>
              </p>
              <Link
                href={`/pengeluaran?year=${data.year}`}
                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline"
              >
                <span>Lihat Rincian Pengeluaran {data.year}</span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <BalanceCharts year={data.year} months={data.months} />
        </div>

        {/* Right Column (5 cols): Income/Expense Pair + Flow Bar + Dark Forest Category Card */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="card-editorial rounded-[20px] p-5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-inflow-soft text-inflow">
                <ArrowDownLeft size={20} weight="bold" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink-secondary">
                Total Pemasukan
              </p>
              <p className="mt-1 font-mono text-[21px] font-bold tabular-nums text-ink">
                {formatRupiah(data.totalIncome)}
              </p>
            </div>

            <div className="card-editorial rounded-[20px] p-5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-expense-soft text-expense">
                <ArrowUpRight size={20} weight="bold" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink-secondary">
                Total Pengeluaran
              </p>
              <p className="mt-1 font-mono text-[21px] font-bold tabular-nums text-expense">
                {formatRupiah(data.totalExpense)}
              </p>
            </div>
          </div>

          {/* Cashflow Proportion Card */}
          <div className="card-editorial rounded-[20px] p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-ink">
                Komposisi Arus Kas {data.year}
              </h2>
              <span className="font-mono text-sm font-bold tabular-nums text-inflow">
                {incomeShare}% Masuk · {expenseShare}% Keluar
              </span>
            </div>
            <div className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-subtle">
              {totalFlow > 0 ? (
                <>
                  <div
                    className="h-full bg-inflow"
                    style={{ width: `${incomeShare}%` }}
                  />
                  <div
                    className="h-full bg-expense"
                    style={{ width: `${expenseShare}%` }}
                  />
                </>
              ) : null}
            </div>
            <div className="mt-3 flex items-center justify-between text-sm text-ink-secondary">
              <span className="flex items-center gap-2 font-medium">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-inflow" />
                Pemasukan
              </span>
              <span className="flex items-center gap-2 font-medium">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-expense" />
                Pengeluaran
              </span>
            </div>
          </div>

          {/* Signature Dark Forest Pine Card: Expense Category Breakdown */}
          <div className="flex-1 rounded-[20px] bg-brand p-6 text-white">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">
                Penyaluran per Kategori {data.year}
              </h2>
              <Link
                href={`/pengeluaran?year=${data.year}`}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-[#CBE2D4] underline underline-offset-4 hover:text-white"
              >
                Rincian
              </Link>
            </div>

            {data.categoryBreakdown.length === 0 ? (
              <p className="mt-4 text-sm text-[#CBE2D4]">
                Belum ada pengeluaran tercatat pada tahun buku {data.year}.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {data.categoryBreakdown.slice(0, 4).map((cat) => (
                  <div key={cat.categoryName}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-semibold text-white">
                        {cat.categoryName}{" "}
                        <span className="font-normal text-[#CBE2D4]">
                          ({cat.transactionCount}x)
                        </span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#E9F5EE]">
                        {formatRupiah(cat.totalAmount)} ({cat.percentage.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-[#6EE7B7]"
                        style={{
                          width: `${Math.max(4, Math.min(100, cat.percentage))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Desktop Accounting Table (Balance Infaq Jan-Dec) */}
      <section className="card-editorial hidden overflow-hidden rounded-[20px] md:block">
        <div className="flex items-center justify-between border-b border-hairline px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-ink">
              Rekapitulasi Bulanan {data.year} (Rupiah)
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Saldo berjalan otomatis dari Januari sampai Desember {data.year}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[15px]">
            <thead>
              <tr className="border-b border-brand bg-brand text-sm font-semibold text-white">
                <th className="px-4 py-3.5 text-center">No</th>
                <th className="px-4 py-3.5">Bulan</th>
                <th className="px-4 py-3.5 text-right">Saldo Awal</th>
                <th className="px-4 py-3.5 text-right">Pemasukan</th>
                <th className="px-4 py-3.5 text-right">Pengeluaran</th>
                <th className="px-4 py-3.5 text-right">Saldo Akhir</th>
                <th className="px-4 py-3.5">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {data.months.map((m, idx) => (
                <tr
                  key={m.month}
                  className={`border-b border-hairline last:border-b-0 ${
                    idx % 2 === 1 ? "bg-canvas/70" : "bg-surface"
                  }`}
                >
                  <td className="px-4 py-3.5 text-center font-mono text-sm tabular-nums text-ink-muted">
                    {m.month}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-ink">
                    {MONTHS_ID[m.month - 1]}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-ink-secondary">
                    {m.hasActivity || m.month === 1
                      ? formatNumberId(m.openingBalance)
                      : "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-inflow">
                    {m.income > 0 ? formatNumberId(m.income) : "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-expense">
                    {m.expense > 0 ? formatNumberId(m.expense) : "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold tabular-nums text-ink">
                    {m.hasActivity ? formatNumberId(m.closingBalance) : "-"}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-ink-secondary">
                    {m.expenseSummary ||
                      (m.hasActivity
                        ? ""
                        : data.isClosed ||
                            (lastActiveMonth > 0 && m.month < lastActiveMonth)
                          ? "Tidak ada transaksi"
                          : "Belum berjalan")}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-brand border-b-4 border-b-brand bg-subtle font-bold text-ink">
                <td colSpan={2} className="px-4 py-4">
                  Total {data.year}
                </td>
                <td className="px-4 py-4 text-right font-mono tabular-nums">
                  {formatNumberId(data.openingBalance)}
                </td>
                <td className="px-4 py-4 text-right font-mono tabular-nums text-inflow">
                  {formatNumberId(data.totalIncome)}
                </td>
                <td className="px-4 py-4 text-right font-mono tabular-nums text-expense">
                  {formatNumberId(data.totalExpense)}
                </td>
                <td className="px-4 py-4 text-right font-mono tabular-nums text-ink">
                  {formatNumberId(data.closingBalance)}
                </td>
                <td className="px-4 py-4 text-sm font-medium text-ink-secondary">
                  Satuan Rupiah
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Mobile Monthly Recap List (< 768px) */}
      <section className="space-y-3 md:hidden">
        <h2 className="text-base font-bold text-ink">
          Rekap Bulanan {data.year}
        </h2>
        {data.months
          .filter((m) => m.hasActivity)
          .slice()
          .reverse()
          .map((m) => (
            <article
              key={m.month}
              className="card-editorial rounded-2xl p-4"
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-hairline pb-3">
                <h3 className="text-base font-bold text-ink">
                  {MONTHS_ID[m.month - 1]} {data.year}
                </h3>
                <p className="font-mono text-base font-bold tabular-nums text-ink">
                  {formatRupiah(m.closingBalance)}
                </p>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-ink-muted">Awal</dt>
                  <dd className="mt-0.5 font-mono font-medium tabular-nums text-ink-secondary">
                    {formatNumberId(m.openingBalance)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Masuk</dt>
                  <dd className="mt-0.5 font-mono font-bold tabular-nums text-inflow">
                    {m.income > 0 ? `+${formatNumberId(m.income)}` : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Keluar</dt>
                  <dd className="mt-0.5 font-mono font-bold tabular-nums text-expense">
                    {m.expense > 0 ? `-${formatNumberId(m.expense)}` : "-"}
                  </dd>
                </div>
              </dl>
              {m.expenseSummary && (
                <p className="mt-3 border-t border-hairline pt-2.5 text-sm text-ink-secondary">
                  {m.expenseSummary}
                </p>
              )}
            </article>
          ))}
        {data.months.every((m) => !m.hasActivity) && (
          <p className="card-editorial rounded-2xl p-6 text-center text-base text-ink-muted">
            Belum ada transaksi bulanan tercatat untuk tahun {data.year}.
          </p>
        )}
      </section>

      {/* Dignified Foundation Officer Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-5 text-sm text-ink-secondary">
        <p>
          Bendahara:{" "}
          <strong className="font-semibold text-ink">
            {data.treasurerName}
          </strong>{" "}
          · Ketua:{" "}
          <strong className="font-semibold text-ink">
            {data.chairpersonName}
          </strong>
        </p>
        <p className="text-ink-muted">
          Rincian per donatur dijaga kerahasiaannya untuk internal pengurus.
        </p>
      </footer>
    </div>
  );
}
