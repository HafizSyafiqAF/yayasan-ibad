"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  Paperclip,
  Eye,
  EyeSlash,
  X,
  CheckCircle,
  WarningCircle,
  LockSimple,
} from "@phosphor-icons/react";
import {
  formatNumberId,
  formatRupiah,
  MONTHS_ID,
  parseRupiahInput,
} from "@/lib/domain/finance";
import { formatShortDateId } from "@/lib/domain/member";
import type { AdminExpensesPayload, ExpenseRecord } from "@/lib/data/expenses";
import { prepareReceiptFile } from "@/lib/client/compress-image";

interface ExpensesManagerProps {
  initialData: AdminExpensesPayload;
}

interface ExpenseFormState {
  expense_date: string;
  category_id: string;
  amount: number;
  recipient: string;
  description: string;
  receipt_path: string | null;
  is_receipt_public: boolean;
  is_historical_recap: boolean;
}

export function ExpensesManager({ initialData }: ExpensesManagerProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminExpensesPayload>(initialData);

  // Filters
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(() => ({
    expense_date: new Date().toISOString().slice(0, 10),
    category_id:
      initialData.categories.find((c) => c.is_active)?.id ??
      initialData.categories[0]?.id ??
      "",
    amount: 0,
    recipient: "",
    description: "",
    receipt_path: null,
    is_receipt_public: true,
    is_historical_recap: false,
  }));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Page feedback
  const [loadingYear, setLoadingYear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const isClosed = data.fiscalYear.is_closed;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalOpen(false);
        setDeleteTarget(null);
      }
    }
    if (modalOpen || deleteTarget) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [modalOpen, deleteTarget]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.expenses.filter((item) => {
      if (monthFilter !== "all" && item.month !== Number(monthFilter)) return false;
      if (catFilter !== "all" && item.category_id !== catFilter) return false;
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

  const summary = useMemo(() => {
    let total = 0;
    const byCat = new Map<string, number>();
    for (const e of filteredExpenses) {
      total += e.amount;
      byCat.set(e.category_name, (byCat.get(e.category_name) ?? 0) + e.amount);
    }
    const breakdown = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]);
    return { total, count: filteredExpenses.length, breakdown };
  }, [filteredExpenses]);

  async function loadYear(targetYear: number) {
    setLoadingYear(true);
    setPageError(null);
    try {
      const res = await fetch(`/api/admin/expenses?year=${targetYear}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as AdminExpensesPayload & { error?: string };
      if (!res.ok) {
        setPageError(json.error ?? "Gagal memuat daftar pengeluaran.");
        return;
      }
      setData(json);
      setMonthFilter("all");
      setCatFilter("all");
    } catch {
      setPageError("Gagal terhubung ke server.");
    } finally {
      setLoadingYear(false);
    }
  }

  function openCreateModal() {
    setEditing(null);
    setFormError(null);
    const today = new Date();
    const defaultDate =
      today.getFullYear() === data.year
        ? today.toISOString().slice(0, 10)
        : `${data.year}-01-01`;
    setForm({
      expense_date: defaultDate,
      category_id:
        data.categories.find((c) => c.is_active)?.id ??
        data.categories[0]?.id ??
        "",
      amount: 0,
      recipient: "",
      description: "",
      receipt_path: null,
      is_receipt_public: true,
      is_historical_recap: false,
    });
    setModalOpen(true);
  }

  function openEditModal(item: ExpenseRecord) {
    setEditing(item);
    setFormError(null);
    setForm({
      expense_date: item.expense_date,
      category_id: item.category_id,
      amount: item.amount,
      recipient: item.recipient,
      description: item.description,
      receipt_path: item.receipt_path,
      is_receipt_public: item.is_receipt_public,
      is_historical_recap: item.is_historical_recap,
    });
    setModalOpen(true);
  }

  async function handleUploadReceipt(file: File) {
    setUploading(true);
    setFormError(null);
    try {
      const prepared = await prepareReceiptFile(file);
      const yearForFile = Number(form.expense_date.slice(0, 4)) || data.year;
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("folder", "expenses");
      fd.append("year", String(yearForFile));

      const res = await fetch("/api/admin/receipts", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { path?: string; error?: string };
      if (!res.ok || !json.path) {
        setFormError(json.error ?? "Gagal mengunggah bukti kwitansi.");
        return;
      }
      setForm((prev) => ({ ...prev, receipt_path: json.path! }));
    } catch {
      setFormError("Gagal mengunggah file bukti.");
    } finally {
      setUploading(false);
    }
  }

  async function handleViewReceipt(storagePath: string) {
    setPageError(null);
    try {
      const res = await fetch(
        `/api/admin/receipts?path=${encodeURIComponent(storagePath)}`
      );
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setPageError(json.error ?? "Gagal membuka bukti pengeluaran.");
        return;
      }
      window.open(json.url, "_blank", "noopener,noreferrer");
    } catch {
      setPageError("Tidak dapat membuka tautan bukti pengeluaran.");
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    if (form.amount <= 0) {
      setFormError("Nominal pengeluaran harus lebih dari Rp 0.");
      return;
    }

    setSaving(true);
    try {
      const url = editing
        ? `/api/admin/expenses/${editing.id}`
        : "/api/admin/expenses";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(json.error ?? "Gagal menyimpan pengeluaran.");
        return;
      }

      const savedYear = Number(form.expense_date.slice(0, 4)) || data.year;
      setModalOpen(false);
      await loadYear(savedYear);
      router.refresh();
      setNotice(
        editing
          ? `Pengeluaran untuk ${form.recipient} berhasil diperbarui.`
          : `Pengeluaran ${formatRupiah(form.amount)} untuk ${form.recipient} berhasil dicatat.`
      );
    } catch {
      setFormError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/expenses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(json.error ?? "Gagal menghapus pengeluaran.");
        return;
      }
      const deletedLabel = `${formatRupiah(deleteTarget.amount)} (${deleteTarget.recipient})`;
      setDeleteTarget(null);
      await loadYear(data.year);
      router.refresh();
      setNotice(`Pengeluaran ${deletedLabel} telah dihapus.`);
    } catch {
      setDeleteError("Gagal terhubung ke server.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="expense-year-select"
            className="text-xs font-medium text-ink-secondary"
          >
            Tahun Buku
          </label>
          <select
            id="expense-year-select"
            value={data.year}
            disabled={loadingYear}
            onChange={(e) => loadYear(Number(e.target.value))}
            className="min-h-11 rounded-md border border-hairline bg-surface px-3.5 py-2 font-mono text-sm font-semibold text-ink focus:border-brand focus:outline-none"
          >
            {data.fiscalYears.map((fy) => (
              <option key={fy.year} value={fy.year}>
                {fy.year} {fy.is_closed ? "(Arsip)" : ""}
              </option>
            ))}
          </select>
        </div>

        {!isClosed && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-hover active:scale-[0.99]"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
            <span>Catat Pengeluaran</span>
          </button>
        )}
      </section>

      {isClosed && (
        <div className="flex items-center gap-2.5 rounded-md border border-hairline bg-subtle px-4 py-3 text-sm text-ink-secondary">
          <LockSimple size={18} weight="regular" aria-hidden="true" />
          <span>
            Tahun buku <strong>{data.year}</strong> berstatus arsip (ditutup).
            Pengeluaran hanya dapat ditinjau.
          </span>
        </div>
      )}

      {/* Summary Strip */}
      <section className="card-editorial rounded-[20px] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <p className="text-sm font-semibold text-ink-muted">
              Total Pengeluaran ({monthFilter === "all" ? `Tahun ${data.year}` : `${MONTHS_ID[Number(monthFilter) - 1]} ${data.year}`})
            </p>
            <p className="mt-1 font-mono text-[26px] font-bold tabular-nums text-expense">
              {formatRupiah(summary.total)}
            </p>
          </div>
          <p className="text-[15px] text-ink-secondary tabular-nums">
            <strong className="font-mono font-bold text-ink">{summary.count}</strong>{" "}
            transaksi tercatat
          </p>
        </div>

        {summary.breakdown.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {summary.breakdown.map(([catName, catSum]) => (
              <span
                key={catName}
                className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3.5 py-1.5 text-sm text-ink-secondary"
              >
                <span>{catName}:</span>
                <strong className="font-mono font-semibold tabular-nums text-ink">
                  {formatRupiah(catSum)}
                </strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-md border border-[#cde0cc] bg-brand-soft px-4 py-3 text-sm text-brand"
        >
          <div className="flex items-center gap-2">
            <CheckCircle size={18} weight="regular" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="rounded p-1 hover:bg-black/5"
          >
            <X size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>
      )}

      {pageError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-[#f2c6c6] bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <WarningCircle
            size={18}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{pageError}</span>
        </div>
      )}

      {/* Filter Bar */}
      <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <MagnifyingGlass
            size={17}
            weight="regular"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari penerima atau keterangan..."
            aria-label="Cari penerima atau keterangan pengeluaran"
            className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
          />
        </div>

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter bulan pengeluaran"
          className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="all">Semua Bulan</option>
          {MONTHS_ID.map((m, idx) => (
            <option key={m} value={idx + 1}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter kategori pengeluaran"
          className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option value="all">Semua Kategori</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </section>

      {/* Expense List */}
      {filteredExpenses.length === 0 ? (
        <section className="rounded-lg border border-hairline bg-surface p-10 text-center">
          <p className="text-sm font-medium text-ink">
            Belum ada catatan pengeluaran pada periode ini.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Klik &quot;Catat Pengeluaran&quot; untuk menambahkan transaksi baru.
          </p>
        </section>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-lg border border-hairline bg-surface md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-subtle/70 text-xs font-semibold tracking-wide text-ink-secondary uppercase">
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Penerima &amp; Keterangan</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                    <th className="px-4 py-3 text-center">Bukti</th>
                    {!isClosed && (
                      <th className="px-4 py-3 text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((item) => (
                    <tr
                      key={item.id}
                      className={`border-b border-hairline/70 last:border-b-0 ${
                        item.is_historical_recap ? "bg-[#faf8f5]" : "bg-surface"
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-secondary">
                        {formatShortDateId(item.expense_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-block rounded-full bg-expense-soft px-2.5 py-0.5 text-xs font-medium text-expense">
                          {item.category_name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">
                          {item.recipient}
                          {item.is_historical_recap && (
                            <span className="ml-2 rounded bg-subtle px-1.5 py-0.5 text-[11px] font-normal text-ink-muted">
                              Rekap historis
                            </span>
                          )}
                        </p>
                        {item.description && (
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            {item.description}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                        {formatRupiah(item.amount)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {item.receipt_path ? (
                          <button
                            type="button"
                            onClick={() => handleViewReceipt(item.receipt_path!)}
                            title={
                              item.is_receipt_public
                                ? "Bukti tampil di Portal Keluarga"
                                : "Bukti hanya untuk Pengurus"
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-surface px-2.5 text-xs font-medium text-brand hover:bg-brand-soft"
                          >
                            {item.is_receipt_public ? (
                              <Eye size={14} weight="regular" aria-hidden="true" />
                            ) : (
                              <EyeSlash size={14} weight="regular" aria-hidden="true" />
                            )}
                            <span>Lihat</span>
                          </button>
                        ) : (
                          <span className="text-xs text-ink-muted">-</span>
                        )}
                      </td>
                      {!isClosed && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Ubah pengeluaran ${item.recipient}`}
                              className="inline-flex h-9 items-center gap-1 rounded-md border border-hairline bg-surface px-2.5 text-xs font-medium text-ink hover:bg-subtle"
                            >
                              <PencilSimple size={14} weight="regular" aria-hidden="true" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(item);
                              }}
                              aria-label={`Hapus pengeluaran ${item.recipient}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-danger hover:bg-danger-soft"
                            >
                              <Trash size={15} weight="regular" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredExpenses.map((item) => (
              <article
                key={item.id}
                className={`rounded-lg border border-hairline p-4 ${
                  item.is_historical_recap ? "bg-[#faf8f5]" : "bg-surface"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs tabular-nums text-ink-muted">
                      {formatShortDateId(item.expense_date)}
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-ink">
                      {item.recipient}
                    </h2>
                    {item.description && (
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-expense-soft px-2.5 py-0.5 text-xs font-medium text-expense">
                    {item.category_name}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                  <p className="font-mono text-base font-semibold tabular-nums text-ink">
                    {formatRupiah(item.amount)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.receipt_path && (
                      <button
                        type="button"
                        onClick={() => handleViewReceipt(item.receipt_path!)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 text-sm font-semibold text-brand"
                      >
                        <Eye size={16} weight="regular" aria-hidden="true" />
                        <span>Bukti</span>
                      </button>
                    )}
                    {!isClosed && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 text-sm font-semibold text-ink"
                        >
                          <PencilSimple size={16} weight="regular" aria-hidden="true" />
                          <span>Ubah</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(item);
                          }}
                          aria-label={`Hapus pengeluaran ${item.recipient}`}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 text-sm font-semibold text-danger"
                        >
                          <Trash size={16} weight="regular" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-hairline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <h2
                id="expense-modal-title"
                className="font-serif text-xl font-medium text-ink"
              >
                {editing ? "Ubah Pengeluaran" : "Catat Pengeluaran Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exp-date"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Tanggal Pengeluaran
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    required
                    value={form.expense_date}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        expense_date: e.target.value,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exp-cat"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Kategori
                  </label>
                  <select
                    id="exp-cat"
                    required
                    value={form.category_id}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        category_id: e.target.value,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  >
                    {data.categories
                      .filter((c) => c.is_active || c.id === form.category_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="exp-amount"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  Nominal Pengeluaran (Rupiah)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-ink-muted">
                    Rp
                  </span>
                  <input
                    id="exp-amount"
                    type="text"
                    inputMode="numeric"
                    required
                    value={form.amount > 0 ? formatNumberId(form.amount) : ""}
                    placeholder="500.000"
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        amount: parseRupiahInput(e.target.value),
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-3.5 pl-10 font-mono text-base font-semibold tabular-nums text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="exp-recipient"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  Penerima / Tujuan
                </label>
                <input
                  id="exp-recipient"
                  type="text"
                  required
                  maxLength={120}
                  value={form.recipient}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, recipient: e.target.value }))
                  }
                  placeholder="Contoh: Daffa Alhadi atau Hj. Tina"
                  className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-desc"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  Keterangan (opsional)
                </label>
                <textarea
                  id="exp-desc"
                  rows={2}
                  maxLength={300}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Contoh: Rawat inap, santunan khitanan, atau bantuan pendidikan"
                  className="w-full rounded-md border border-hairline bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              {/* Receipt Attachment */}
              <div className="rounded-md border border-hairline bg-canvas p-3.5">
                <p className="text-xs font-medium text-ink">
                  Foto Bukti Transfer / Kwitansi (opsional, maks. 2 MB)
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {form.receipt_path ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleViewReceipt(form.receipt_path!)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-brand hover:bg-brand-soft"
                      >
                        <Eye size={15} weight="regular" aria-hidden="true" />
                        <span>Pratinjau Bukti</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, receipt_path: null }))
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-danger hover:bg-danger-soft"
                      >
                        <Trash size={14} weight="regular" aria-hidden="true" />
                        <span>Hapus Lampiran</span>
                      </button>
                    </>
                  ) : (
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-hairline bg-surface px-3.5 text-xs font-medium text-ink hover:bg-subtle">
                      <Paperclip size={15} weight="regular" aria-hidden="true" />
                      <span>
                        {uploading ? "Mengunggah..." : "Pilih Foto atau PDF"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="sr-only"
                        disabled={uploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadReceipt(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                </div>

                <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={form.is_receipt_public}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        is_receipt_public: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 accent-brand"
                  />
                  <span>
                    <strong className="font-medium text-ink">
                      Tampilkan bukti ini ke Portal Keluarga.
                    </strong>{" "}
                    Matikan jika nota berisi rincian medis pribadi.
                  </span>
                </label>
              </div>

              {editing?.is_historical_recap && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={!form.is_historical_recap}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        is_historical_recap: !e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-brand"
                  />
                  <span>Tandai sudah dilengkapi (hapus label Rekap Historis)</span>
                </label>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#f2c6c6] bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
                >
                  <WarningCircle
                    size={18}
                    weight="regular"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-11 rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary hover:bg-subtle"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="min-h-11 rounded-md bg-brand px-5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Pengeluaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-expense-title"
        >
          <div className="w-full max-w-md rounded-lg border border-hairline bg-surface p-6">
            <h2
              id="delete-expense-title"
              className="font-serif text-xl font-medium text-ink"
            >
              Hapus Pengeluaran?
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Transaksi{" "}
              <strong className="font-mono text-ink">
                {formatRupiah(deleteTarget.amount)}
              </strong>{" "}
              untuk{" "}
              <strong className="text-ink">{deleteTarget.recipient}</strong>{" "}
              ({formatShortDateId(deleteTarget.expense_date)}) akan dihapus dan
              saldo berjalan otomatis dihitung ulang.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-md border border-[#f2c6c6] bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
              >
                <WarningCircle
                  size={18}
                  weight="regular"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-11 rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary hover:bg-subtle"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-11 rounded-md bg-danger px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Hapus Transaksi"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
