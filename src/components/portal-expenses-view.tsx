"use client";

import { useEffect, useMemo, useState } from "react";
import {
  MagnifyingGlass,
  Eye,
  WarningCircle,
  X,
  ArrowSquareOut,
  FilePdf,
  Receipt,
} from "@phosphor-icons/react";
import { formatRupiah, MONTHS_ID } from "@/lib/domain/finance";
import { formatShortDateId } from "@/lib/domain/member";
import type { PortalExpensesPayload } from "@/lib/data/portal";
import { PortalExportBar } from "@/components/portal-export-bar";

interface PortalExpensesViewProps {
  initialData: PortalExpensesPayload;
  canExport?: boolean;
}

interface ReceiptPreviewState {
  recipient: string;
  dateLabel: string;
  url: string;
  isPdf: boolean;
}

export function PortalExpensesView({
  initialData,
  canExport = false,
}: PortalExpensesViewProps) {
  const [data, setData] = useState<PortalExpensesPayload>(initialData);
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loadingYear, setLoadingYear] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ReceiptPreviewState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  const uniqueCategories = useMemo(
    () =>
      Array.from(new Set(data.expenses.map((e) => e.category_name))).sort(),
    [data.expenses]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.expenses.filter((item) => {
      if (monthFilter !== "all" && item.month !== Number(monthFilter)) {
        return false;
      }
      if (catFilter !== "all" && item.category_name !== catFilter) {
        return false;
      }
      if (
        q &&
        !item.recipient.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.expenses, monthFilter, catFilter, search]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, item) => sum + item.amount, 0),
    [filtered]
  );

  async function handleYearChange(targetYear: number) {
    setLoadingYear(true);
    setError(null);
    try {
      const res = await fetch(`/api/portal/expenses?year=${targetYear}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as PortalExpensesPayload & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Gagal memuat pengeluaran tahun terpilih.");
        return;
      }
      setData(json);
      setMonthFilter("all");
      setCatFilter("all");
      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("year", String(json.year));
        window.history.replaceState(null, "", nextUrl.toString());
      }
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoadingYear(false);
    }
  }

  async function handleOpenReceipt(
    item: PortalExpensesPayload["expenses"][number]
  ) {
    setOpeningId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/portal/receipts/${item.id}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        url?: string;
        isPdf?: boolean;
        error?: string;
      };
      if (!res.ok || !json.url || !json.url.startsWith("https://")) {
        setError(json.error ?? "Bukti pengeluaran tidak tersedia.");
        return;
      }
      setPreview({
        recipient: item.recipient,
        dateLabel: formatShortDateId(item.expense_date),
        url: json.url,
        isPdf: Boolean(json.isPdf),
      });
    } catch {
      setError("Gagal membuka bukti pengeluaran.");
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Year Selector + Filtered Total */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label
            htmlFor="portal-exp-year"
            className="text-sm font-semibold text-ink-secondary"
          >
            Tahun Buku
          </label>
          <select
            id="portal-exp-year"
            value={data.year}
            disabled={loadingYear}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-border-strong bg-surface px-4 py-2 font-mono text-base font-bold text-ink focus:border-brand focus:outline-none"
          >
            {data.availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          {loadingYear && (
            <span className="text-sm text-ink-muted">Memuat...</span>
          )}
        </div>

        <p className="text-[15px] text-ink-secondary">
          Ditampilkan:{" "}
          <strong className="font-mono font-bold tabular-nums text-expense">
            {formatRupiah(filteredTotal)}
          </strong>{" "}
          ({filtered.length} transaksi)
        </p>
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

      {/* Export Bar (Admin only) */}
      {canExport && <PortalExportBar year={data.year} view="expenses" />}

      {/* Top Expense Summary Card with Category Progress Bars */}
      <section className="card-editorial rounded-[20px] p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
          <div>
            <p className="text-sm font-semibold text-ink-secondary">
              Total Penyaluran Dana {data.year}
            </p>
            <p className="mt-1 font-mono text-[28px] font-bold tabular-nums text-expense sm:text-3xl">
              {formatRupiah(data.totalExpense)}
            </p>
          </div>
          <span className="rounded-full bg-subtle px-3.5 py-1.5 text-sm font-semibold text-ink-secondary">
            {data.transactionCount} transaksi tercatat
          </span>
        </div>

        {data.categoryBreakdown.length > 0 ? (
          <div className="mt-4 space-y-3.5">
            {data.categoryBreakdown.map((cat) => (
              <div key={cat.categoryName}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-ink">
                    {cat.categoryName}{" "}
                    <span className="font-normal text-ink-muted">
                      ({cat.transactionCount}x)
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-ink-secondary">
                    {formatRupiah(cat.totalAmount)} ({cat.percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{
                      width: `${Math.max(3, Math.min(100, cat.percentage))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-muted">
            Belum ada penyaluran dana tercatat pada tahun {data.year}.
          </p>
        )}
      </section>

      {/* Search + Month Select + Clickable Category Pills */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <MagnifyingGlass
              size={19}
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari penerima atau keterangan..."
              aria-label="Cari penerima atau keterangan pengeluaran"
              className="min-h-12 w-full rounded-xl border border-border-strong bg-surface py-2.5 pr-4 pl-10 text-base text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter bulan pengeluaran"
            className="min-h-12 rounded-xl border border-border-strong bg-surface px-4 py-2 text-[15px] font-medium text-ink focus:border-brand focus:outline-none"
          >
            <option value="all">Semua Bulan</option>
            {MONTHS_ID.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {uniqueCategories.length > 0 && (
          <div
            role="group"
            aria-label="Filter kategori pengeluaran"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setCatFilter("all")}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${
                catFilter === "all"
                  ? "bg-brand text-white"
                  : "border border-hairline bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
              }`}
            >
              Semua Kategori
            </button>
            {uniqueCategories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${
                  catFilter === c
                    ? "bg-brand text-white"
                    : "border border-hairline bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Expense List */}
      {filtered.length === 0 ? (
        <section className="card-editorial rounded-[20px] p-10 text-center">
          <p className="text-base font-semibold text-ink">
            Tidak ada pengeluaran tercatat pada filter ini.
          </p>
        </section>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="card-editorial hidden overflow-hidden rounded-[20px] md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[15px]">
                <thead>
                  <tr className="border-b border-brand bg-brand text-sm font-semibold text-white">
                    <th className="px-4 py-3.5">Tanggal</th>
                    <th className="px-4 py-3.5">Kategori</th>
                    <th className="px-4 py-3.5">Penerima &amp; Keterangan</th>
                    <th className="px-4 py-3.5 text-right">Nominal</th>
                    <th className="px-4 py-3.5 text-center">Bukti</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={`border-b border-hairline last:border-b-0 ${
                        idx % 2 === 1 ? "bg-canvas/70" : "bg-surface"
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium tabular-nums text-ink-secondary">
                        {formatShortDateId(item.expense_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="inline-block rounded-full bg-expense-soft px-3 py-1 text-sm font-semibold text-expense">
                          {item.category_name}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-ink">{item.recipient}</p>
                        {item.description && (
                          <p className="mt-0.5 text-sm text-ink-secondary">
                            {item.description}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold tabular-nums text-expense">
                        {formatRupiah(item.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {item.has_public_receipt ? (
                          <button
                            type="button"
                            disabled={openingId === item.id}
                            onClick={() => handleOpenReceipt(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 text-sm font-semibold text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
                          >
                            <Eye size={16} weight="regular" aria-hidden="true" />
                            <span>
                              {openingId === item.id ? "Membuka..." : "Bukti"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-sm text-ink-muted">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Transaction Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="card-editorial rounded-2xl p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-expense-soft text-expense">
                    <Receipt size={20} weight="regular" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-expense-soft px-2.5 py-0.5 text-sm font-semibold text-expense">
                        {item.category_name}
                      </span>
                      <span className="text-sm font-medium tabular-nums text-ink-muted">
                        {formatShortDateId(item.expense_date)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-ink">
                      {item.recipient}
                    </h3>
                    {item.description && (
                      <p className="mt-0.5 text-sm text-ink-secondary">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-hairline pt-3">
                  <p className="font-mono text-lg font-bold tabular-nums text-expense">
                    {formatRupiah(item.amount)}
                  </p>
                  {item.has_public_receipt && (
                    <button
                      type="button"
                      disabled={openingId === item.id}
                      onClick={() => handleOpenReceipt(item)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-50"
                    >
                      <Eye size={17} weight="regular" aria-hidden="true" />
                      <span>
                        {openingId === item.id ? "Membuka..." : "Lihat Bukti"}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* In-App Receipt Lightbox Modal */}
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[20px] border border-hairline bg-surface"
          >
            <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
              <div>
                <h2
                  id="receipt-modal-title"
                  className="text-base font-bold text-ink"
                >
                  Bukti Pengeluaran: {preview.recipient}
                </h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Tanggal {preview.dateLabel} · Tautan aktif selama 5 menit
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Tutup pratinjau bukti"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-hairline text-ink-secondary hover:bg-subtle hover:text-ink"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-canvas p-4">
              {preview.isPdf ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-hairline bg-surface px-6 py-10 text-center">
                  <FilePdf
                    size={40}
                    weight="regular"
                    className="text-expense"
                    aria-hidden="true"
                  />
                  <p className="text-base font-semibold text-ink">
                    Lampiran berbentuk dokumen PDF.
                  </p>
                  <p className="text-sm text-ink-secondary">
                    Tekan tombol di bawah untuk membuka dokumen secara penuh.
                  </p>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.url}
                  alt={`Bukti pengeluaran ${preview.recipient}`}
                  className="mx-auto max-h-[65dvh] w-auto rounded-xl border border-hairline bg-surface object-contain"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hairline px-5 py-4">
              <a
                href={preview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-brand hover:bg-brand-soft"
              >
                <ArrowSquareOut size={17} weight="regular" aria-hidden="true" />
                <span>
                  {preview.isPdf ? "Buka Dokumen PDF" : "Buka Ukuran Penuh"}
                </span>
              </a>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-hover"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
