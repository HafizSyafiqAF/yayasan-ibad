"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  WarningCircle,
  CopySimple,
  Paperclip,
  Eye,
  Trash,
  FloppyDisk,
  LockSimple,
  X,
  Table,
  ListChecks,
} from "@phosphor-icons/react";
import {
  formatNumberId,
  formatRupiah,
  MONTHS_ID,
  MONTHS_SHORT_ID,
  parseRupiahInput,
} from "@/lib/domain/finance";
import { MEMBER_STATUS_LABEL } from "@/lib/domain/member";
import type { AdminIncomesPayload, IncomeRecord } from "@/lib/data/incomes";
import { prepareReceiptFile } from "@/lib/client/compress-image";

interface DraftEntry {
  checked: boolean;
  amount: number;
  paid_at: string;
  note: string;
  receipt_path: string | null;
}

interface IncomesManagerProps {
  initialData: AdminIncomesPayload;
}

function buildMonthDrafts(
  data: AdminIncomesPayload,
  month: number
): Record<string, DraftEntry> {
  const byMember = new Map<string, IncomeRecord>();
  for (const row of data.incomes) {
    if (row.month === month) {
      byMember.set(row.member_id, row);
    }
  }
  const drafts: Record<string, DraftEntry> = {};
  for (const m of data.members) {
    const existing = byMember.get(m.id);
    drafts[m.id] = existing
      ? {
          checked: existing.amount > 0,
          amount: existing.amount,
          paid_at: existing.paid_at ?? "",
          note: existing.note ?? "",
          receipt_path: existing.receipt_path,
        }
      : {
          checked: false,
          amount: 0,
          paid_at: "",
          note: "",
          receipt_path: null,
        };
  }
  return drafts;
}

export function IncomesManager({ initialData }: IncomesManagerProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminIncomesPayload>(initialData);
  const [viewMode, setViewMode] = useState<"quick" | "matrix">("quick");
  const [selectedMonth, setSelectedMonth] = useState<number>(() => {
    const currentMonth = new Date().getMonth() + 1;
    return initialData.year === new Date().getFullYear() ? currentMonth : 1;
  });

  const [drafts, setDrafts] = useState<Record<string, DraftEntry>>(() =>
    buildMonthDrafts(
      initialData,
      initialData.year === new Date().getFullYear()
        ? new Date().getMonth() + 1
        : 1
    )
  );
  const [dirtyMemberIds, setDirtyMemberIds] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<"all" | "unpaid" | "paid">("all");
  const [showInactive, setShowInactive] = useState(false);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [switchOverride, setSwitchOverride] = useState<boolean | undefined>(undefined);
  const [pendingSwitch, setPendingSwitch] = useState<
    { type: "month"; month: number } | { type: "year"; year: number } | null
  >(null);

  const [loadingYear, setLoadingYear] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingMemberId, setUploadingMemberId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isClosed = data.fiscalYear.is_closed;

  // Map previous month's amounts for quick-fill suggestions
  const prevMonthAmountByMember = useMemo(() => {
    const map = new Map<string, number>();
    if (selectedMonth === 1) {
      for (const r of data.prevDecIncomes) {
        if (r.amount > 0) map.set(r.member_id, r.amount);
      }
    } else {
      for (const r of data.incomes) {
        if (r.month === selectedMonth - 1 && r.amount > 0) {
          map.set(r.member_id, r.amount);
        }
      }
    }
    return map;
  }, [data.incomes, data.prevDecIncomes, selectedMonth]);

  // Override info for selected month
  const currentOverride = useMemo(
    () => data.overrides.find((o) => o.month === selectedMonth) ?? null,
    [data.overrides, selectedMonth]
  );

  // Active payer roster (status aktif / aktif_kk)
  const activeMembers = useMemo(
    () =>
      data.members.filter(
        (m) => m.status === "aktif" || m.status === "aktif_kk"
      ),
    [data.members]
  );

  // Visible members for quick input
  const visibleMembers = useMemo(() => {
    const base = showInactive ? data.members : activeMembers;
    return base.filter((m) => {
      const d = drafts[m.id];
      const isPaid = Boolean(d && d.checked && d.amount > 0);
      if (statusFilter === "paid") return isPaid;
      if (statusFilter === "unpaid") return !isPaid;
      return true;
    });
  }, [showInactive, data.members, activeMembers, drafts, statusFilter]);

  // Monthly totals for quick summary & month tabs
  const monthStats = useMemo(() => {
    let draftTotal = 0;
    let activePaidCount = 0;
    for (const m of data.members) {
      const d = drafts[m.id];
      if (d && d.checked && d.amount > 0) {
        draftTotal += d.amount;
        if (m.status === "aktif" || m.status === "aktif_kk") {
          activePaidCount += 1;
        }
      }
    }
    return {
      draftTotal,
      activePaidCount,
      activeUnpaidCount: Math.max(0, activeMembers.length - activePaidCount),
    };
  }, [data.members, activeMembers.length, drafts]);

  // Matrix lookup: memberId -> month -> amount
  const matrixLookup = useMemo(() => {
    const map = new Map<string, Map<number, number>>();
    const monthTotals = new Array<number>(12).fill(0);
    const monthCounts = new Array<number>(12).fill(0);
    for (const r of data.incomes) {
      if (r.amount <= 0) continue;
      let mMap = map.get(r.member_id);
      if (!mMap) {
        mMap = new Map<number, number>();
        map.set(r.member_id, mMap);
      }
      mMap.set(r.month, r.amount);
      monthTotals[r.month - 1] += r.amount;
      monthCounts[r.month - 1] += 1;
    }
    const grandTotal = monthTotals.reduce((a, b) => a + b, 0);
    return { map, monthTotals, monthCounts, grandTotal };
  }, [data.incomes]);

  async function loadYear(targetYear: number, nextMonth?: number) {
    setLoadingYear(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/incomes?year=${targetYear}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as AdminIncomesPayload & { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Gagal memuat data tahun buku.");
        return;
      }
      const m = nextMonth ?? selectedMonth;
      setData(json);
      setSelectedMonth(m);
      setDrafts(buildMonthDrafts(json, m));
      setDirtyMemberIds(new Set());
      setSwitchOverride(undefined);
      setExpandedMemberId(null);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoadingYear(false);
    }
  }

  function requestYearChange(targetYear: number) {
    if (dirtyMemberIds.size > 0 || switchOverride !== undefined) {
      setPendingSwitch({ type: "year", year: targetYear });
      return;
    }
    void loadYear(targetYear);
  }

  function handleSelectMonth(month: number, force = false) {
    if (!force && month !== selectedMonth && (dirtyMemberIds.size > 0 || switchOverride !== undefined)) {
      setPendingSwitch({ type: "month", month });
      return;
    }
    setPendingSwitch(null);
    setSelectedMonth(month);
    setDrafts(buildMonthDrafts(data, month));
    setDirtyMemberIds(new Set());
    setSwitchOverride(undefined);
    setExpandedMemberId(null);
    setError(null);
  }

  function updateDraft(memberId: string, patch: Partial<DraftEntry>) {
    setDrafts((prev) => ({
      ...prev,
      [memberId]: {
        ...(prev[memberId] ?? {
          checked: false,
          amount: 0,
          paid_at: "",
          note: "",
          receipt_path: null,
        }),
        ...patch,
      },
    }));
    setDirtyMemberIds((prev) => {
      const next = new Set(prev);
      next.add(memberId);
      return next;
    });
  }

  function handleToggleCheck(memberId: string, checked: boolean) {
    if (isClosed) return;
    const current = drafts[memberId];
    if (checked) {
      const suggested =
        current && current.amount > 0
          ? current.amount
          : (prevMonthAmountByMember.get(memberId) ?? 0);
      updateDraft(memberId, { checked: true, amount: suggested });
    } else {
      updateDraft(memberId, { checked: false, amount: 0 });
    }
  }

  function handleApplyPrevMonthSuggestions() {
    if (isClosed) return;
    let filled = 0;
    const nextDrafts = { ...drafts };
    const nextDirty = new Set(dirtyMemberIds);

    for (const m of activeMembers) {
      const cur = nextDrafts[m.id];
      const prevAmt = prevMonthAmountByMember.get(m.id) ?? 0;
      if (prevAmt > 0 && (!cur || !cur.checked || cur.amount === 0)) {
        nextDrafts[m.id] = {
          ...(cur ?? { paid_at: "", note: "", receipt_path: null }),
          checked: true,
          amount: prevAmt,
        };
        nextDirty.add(m.id);
        filled += 1;
      }
    }

    if (filled === 0) {
      setNotice(
        "Tidak ada saran nominal baru dari bulan sebelumnya (atau semua penyetor sudah terisi)."
      );
      return;
    }

    setDrafts(nextDrafts);
    setDirtyMemberIds(nextDirty);
    setNotice(
      `${filled} nominal dari bulan sebelumnya diisikan sebagai draf. Periksa kembali lalu klik Simpan.`
    );
  }

  async function handleUploadReceipt(memberId: string, file: File) {
    if (isClosed) return;
    setUploadingMemberId(memberId);
    setError(null);

    try {
      const prepared = await prepareReceiptFile(file);
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("folder", "incomes");
      fd.append("year", String(data.year));

      const res = await fetch("/api/admin/receipts", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { path?: string; error?: string };
      if (!res.ok || !json.path) {
        setError(json.error ?? "Gagal mengunggah bukti transfer.");
        return;
      }
      updateDraft(memberId, { receipt_path: json.path });
      setNotice("Bukti transfer diunggah. Jangan lupa klik Simpan Pemasukan.");
    } catch {
      setError("Gagal mengunggah file bukti.");
    } finally {
      setUploadingMemberId(null);
    }
  }

  async function handleViewReceipt(storagePath: string) {
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/receipts?path=${encodeURIComponent(storagePath)}`
      );
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Gagal membuka bukti transfer.");
        return;
      }
      window.open(json.url, "_blank", "noopener,noreferrer");
    } catch {
      setError("Tidak dapat membuka tautan bukti transfer.");
    }
  }

  async function handleSaveMonth() {
    if (isClosed) return;
    setError(null);
    setNotice(null);

    const changedIds = Array.from(dirtyMemberIds);
    // Validate that checked items have amount > 0
    for (const id of changedIds) {
      const d = drafts[id];
      if (d?.checked && d.amount <= 0) {
        const mem = data.members.find((m) => m.id === id);
        setError(
          `Nominal untuk ${mem?.full_name ?? "anggota"} masih Rp 0. Isi nominal atau hapus centangnya.`
        );
        return;
      }
    }

    if (changedIds.length === 0 && switchOverride === undefined) {
      return;
    }

    const entriesToSend = changedIds.map((memberId) => {
      const d = drafts[memberId];
      return {
        member_id: memberId,
        amount: d.checked ? d.amount : 0,
        paid_at: d.paid_at || null,
        note: d.note,
        receipt_path: d.checked ? d.receipt_path : null,
      };
    });

    setSaving(true);
    try {
      const res = await fetch("/api/admin/incomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: data.year,
          month: selectedMonth,
          switch_from_historical: switchOverride,
          entries: entriesToSend,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        monthTotal?: number;
        payerCount?: number;
      };
      if (!res.ok) {
        setError(json.error ?? "Gagal menyimpan pemasukan.");
        return;
      }

      await loadYear(data.year, selectedMonth);
      router.refresh();
      setNotice(
        `Pemasukan ${MONTHS_ID[selectedMonth - 1]} ${data.year} tersimpan (${json.payerCount ?? 0} penyetor, total ${formatRupiah(json.monthTotal ?? 0)}).`
      );
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  const hasUnsaved = dirtyMemberIds.size > 0 || switchOverride !== undefined;

  return (
    <div className="space-y-6 pb-20">
      {/* Top Controls: Year & Mode */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="income-year-select"
            className="text-xs font-medium text-ink-secondary"
          >
            Tahun Buku
          </label>
          <select
            id="income-year-select"
            value={data.year}
            disabled={loadingYear}
            onChange={(e) => requestYearChange(Number(e.target.value))}
            className="min-h-11 rounded-md border border-hairline bg-surface px-3.5 py-2 font-mono text-sm font-semibold text-ink focus:border-brand focus:outline-none"
          >
            {data.fiscalYears.map((fy) => (
              <option key={fy.year} value={fy.year}>
                {fy.year} {fy.is_closed ? "(Arsip)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div
          role="tablist"
          aria-label="Mode tampilan pemasukan"
          className="inline-flex rounded-xl border border-hairline bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "quick"}
            onClick={() => setViewMode("quick")}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold transition-colors ${
              viewMode === "quick"
                ? "bg-brand text-white"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <ListChecks size={18} weight="regular" aria-hidden="true" />
            <span>Input Bulanan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "matrix"}
            onClick={() => setViewMode("matrix")}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold transition-colors ${
              viewMode === "matrix"
                ? "bg-brand text-white"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <Table size={18} weight="regular" aria-hidden="true" />
            <span>Tabel 1 Tahun</span>
          </button>
        </div>
      </section>

      {isClosed && (
        <div className="flex items-center gap-2.5 rounded-md border border-hairline bg-subtle px-4 py-3 text-sm text-ink-secondary">
          <LockSimple size={18} weight="regular" aria-hidden="true" />
          <span>
            Tahun buku <strong>{data.year}</strong> berstatus arsip (ditutup).
            Data hanya dapat ditinjau.
          </span>
        </div>
      )}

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

      {error && (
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
          <span>{error}</span>
        </div>
      )}

      {viewMode === "quick" ? (
        <>
          {/* Month Selector Strip */}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-12">
            {MONTHS_SHORT_ID.map((lbl, idx) => {
              const m = idx + 1;
              const isSelected = m === selectedMonth;
              const hasDetail = matrixLookup.monthTotals[idx] > 0;
              const hasOv = data.overrides.some(
                (o) => o.month === m && o.use_override && o.historical_amount > 0
              );
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => handleSelectMonth(m)}
                  className={`flex min-h-11 flex-col items-center justify-center rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? "border-brand bg-brand text-white"
                      : "border-hairline bg-surface text-ink-secondary hover:border-[#cfcec7] hover:text-ink"
                  }`}
                >
                  <span>{lbl}</span>
                  <span
                    className={`mt-1 h-1.5 w-1.5 rounded-full ${
                      hasDetail
                        ? isSelected
                          ? "bg-white"
                          : "bg-brand"
                        : hasOv
                        ? isSelected
                          ? "bg-amber-200"
                          : "bg-expense"
                        : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Monthly KPI Summary Strip */}
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-4">
            <div className="bg-surface px-4 py-3.5">
              <p className="text-xs text-ink-muted">Periode Aktif</p>
              <p className="mt-1 text-base font-semibold text-ink">
                {MONTHS_ID[selectedMonth - 1]} {data.year}
              </p>
            </div>
            <div className="bg-surface px-4 py-3.5">
              <p className="text-xs text-ink-muted">Total Rincian Bulan Ini</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-brand">
                {formatRupiah(monthStats.draftTotal)}
              </p>
            </div>
            <div className="bg-surface px-4 py-3.5">
              <p className="text-xs text-ink-muted">Sudah Setor</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
                {monthStats.activePaidCount} / {activeMembers.length}
              </p>
            </div>
            <div className="bg-surface px-4 py-3.5">
              <p className="text-xs text-ink-muted">Belum Setor</p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-expense">
                {monthStats.activeUnpaidCount} orang/KK
              </p>
            </div>
          </section>

          {/* Historical Reconciliation Banner (e.g., Jan-Nov 2026) */}
          {currentOverride && currentOverride.use_override && (
            <section className="rounded-lg border border-[#e7d7b1] bg-expense-soft/60 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-expense">
                    Bulan ini masih memakai Rekap Historis:{" "}
                    <span className="font-mono tabular-nums">
                      {formatRupiah(currentOverride.historical_amount)}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Rincian per donatur saat ini:{" "}
                    <strong className="font-mono tabular-nums text-ink">
                      {formatRupiah(monthStats.draftTotal)}
                    </strong>{" "}
                    (Selisih:{" "}
                    <span className="font-mono tabular-nums">
                      {formatRupiah(
                        monthStats.draftTotal - currentOverride.historical_amount
                      )}
                    </span>
                    ). Balance Infaq tetap menampilkan angka historis sampai
                    Anda beralih ke rincian.
                  </p>
                </div>
                {!isClosed && monthStats.draftTotal > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#d9c18a] bg-surface px-3 py-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={switchOverride === true}
                      onChange={(e) =>
                        setSwitchOverride(e.target.checked ? true : undefined)
                      }
                      className="h-4 w-4 accent-brand"
                    />
                    <span>Gunakan rincian ini di Balance Infaq saat disimpan</span>
                  </label>
                )}
              </div>
            </section>
          )}

          {/* Quick Toolbar */}
          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: "all", label: "Semua" },
                  { key: "unpaid", label: "Belum Setor" },
                  { key: "paid", label: "Sudah Setor" },
                ] as const
              ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                      statusFilter === tab.key
                        ? "border-brand bg-brand-soft text-brand"
                        : "border-hairline bg-surface text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

              <label className="ml-1 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-secondary">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="h-5 w-5 accent-brand"
                />
                <span>Tampilkan Gabung KK, Anak &amp; Almarhum</span>
              </label>
            </div>

            {!isClosed && (
              <button
                type="button"
                onClick={handleApplyPrevMonthSuggestions}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-hairline bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle"
              >
                <CopySimple size={18} weight="regular" aria-hidden="true" />
                <span>Isi Nominal Bulan Lalu</span>
              </button>
            )}
          </section>

          {/* Checklist Rows */}
          <div className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline bg-surface">
            {visibleMembers.length === 0 ? (
              <p className="p-8 text-center text-sm text-ink-muted">
                Tidak ada penyetor pada filter ini.
              </p>
            ) : (
              visibleMembers.map((m) => {
                const d = drafts[m.id] ?? {
                  checked: false,
                  amount: 0,
                  paid_at: "",
                  note: "",
                  receipt_path: null,
                };
                const prevAmt = prevMonthAmountByMember.get(m.id);
                const isExpanded = expandedMemberId === m.id;
                const isDirty = dirtyMemberIds.has(m.id);

                return (
                  <div
                    key={m.id}
                    className={`p-4 transition-colors ${
                      isDirty ? "bg-brand-soft/30" : "bg-surface"
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      {/* Left: Checkbox & Name */}
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          disabled={isClosed}
                          checked={d.checked}
                          onChange={(e) =>
                            handleToggleCheck(m.id, e.target.checked)
                          }
                          className="mt-1 h-5 w-5 shrink-0 accent-brand"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink">
                              {m.full_name}
                            </span>
                            {m.status !== "aktif" && (
                              <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                                {MEMBER_STATUS_LABEL[m.status]}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {m.branch_name}
                            {prevAmt ? (
                              <span>
                                {" "}
                                · Bulan lalu:{" "}
                                <span className="font-mono tabular-nums">
                                  {formatRupiah(prevAmt)}
                                </span>
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </label>

                      {/* Right: Rupiah Input & Attachment Trigger */}
                      <div className="flex items-center gap-2 pl-8 sm:pl-0">
                        <div className="relative flex-1 sm:w-48 sm:flex-none">
                          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-ink-muted">
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={isClosed}
                            aria-label={`Nominal infaq ${m.full_name}`}
                            value={d.amount > 0 ? formatNumberId(d.amount) : ""}
                            placeholder="0"
                            onChange={(e) => {
                              const val = parseRupiahInput(e.target.value);
                              updateDraft(m.id, {
                                amount: val,
                                checked: val > 0,
                              });
                            }}
                            className="min-h-12 w-full rounded-xl border border-border-strong bg-surface py-2.5 pr-3.5 pl-10 text-right font-mono text-base font-bold tabular-nums text-ink focus:border-brand focus:outline-none disabled:bg-subtle"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMemberId(isExpanded ? null : m.id)
                          }
                          aria-expanded={isExpanded}
                          title="Catatan & bukti transfer"
                          className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                            d.receipt_path || d.note
                              ? "border-brand bg-brand-soft text-brand"
                              : "border-hairline bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
                          }`}
                        >
                          <Paperclip size={18} weight="regular" aria-hidden="true" />
                          <span>Bukti</span>
                        </button>
                      </div>
                    </div>

                    {/* Expandable Note & Receipt Upload */}
                    {isExpanded && (
                      <div className="mt-3 grid gap-3 border-t border-hairline pt-3 pl-8 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs text-ink-muted">
                            Tanggal Transfer (opsional)
                          </label>
                          <input
                            type="date"
                            disabled={isClosed}
                            value={d.paid_at}
                            onChange={(e) =>
                              updateDraft(m.id, { paid_at: e.target.value })
                            }
                            className="min-h-10 w-full rounded-md border border-hairline bg-surface px-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-ink-muted">
                            Catatan (opsional)
                          </label>
                          <input
                            type="text"
                            disabled={isClosed}
                            maxLength={250}
                            value={d.note}
                            onChange={(e) =>
                              updateDraft(m.id, { note: e.target.value })
                            }
                            placeholder="Mis. transfer gabung 2 bulan"
                            className="min-h-10 w-full rounded-md border border-hairline bg-surface px-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-ink-muted">
                            Bukti Transfer (JPG/PNG/PDF, maks. 2MB)
                          </label>
                          <div className="flex items-center gap-2">
                            {d.receipt_path ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleViewReceipt(d.receipt_path!)}
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-brand hover:bg-brand-soft"
                                >
                                  <Eye size={15} weight="regular" aria-hidden="true" />
                                  <span>Lihat Bukti</span>
                                </button>
                                {!isClosed && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDraft(m.id, { receipt_path: null })
                                    }
                                    aria-label="Hapus bukti transfer"
                                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-hairline text-danger hover:bg-danger-soft"
                                  >
                                    <Trash size={15} weight="regular" aria-hidden="true" />
                                  </button>
                                )}
                              </>
                            ) : !isClosed ? (
                              <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle">
                                <Paperclip size={15} weight="regular" aria-hidden="true" />
                                <span>
                                  {uploadingMemberId === m.id
                                    ? "Mengunggah..."
                                    : "Unggah Foto/PDF"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  className="sr-only"
                                  disabled={uploadingMemberId === m.id}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleUploadReceipt(m.id, f);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            ) : (
                              <span className="text-xs text-ink-muted">
                                Tidak ada lampiran
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Sticky Bottom Save Bar (docked above mobile bottom nav & offset for desktop sidebar) */}
          {!isClosed && hasUnsaved && (
            <div className="fixed inset-x-0 bottom-[68px] z-40 border-t border-hairline bg-surface/95 px-4 py-3 shadow-md backdrop-blur-sm lg:bottom-0 lg:left-[260px]">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <span className="font-semibold text-ink">
                    {dirtyMemberIds.size} baris diubah
                  </span>
                  <span className="text-ink-secondary">
                    {" "}
                    · Total {MONTHS_ID[selectedMonth - 1]}:{" "}
                  </span>
                  <strong className="font-mono tabular-nums text-brand">
                    {formatRupiah(monthStats.draftTotal)}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectMonth(selectedMonth, true)}
                    className="min-h-11 rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary hover:bg-subtle"
                  >
                    Batalkan
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveMonth}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md bg-brand px-5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    <FloppyDisk size={18} weight="regular" aria-hidden="true" />
                    <span>{saving ? "Menyimpan..." : "Simpan Pemasukan"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Mode 2: Yearly Matrix (In Infaq Jan-Dec) */
        <section className="overflow-hidden rounded-lg border border-hairline bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-brand text-white">
                  <th className="sticky left-0 z-10 min-w-52 bg-brand px-3 py-3 font-semibold">
                    Nama Anggota ({data.year})
                  </th>
                  {MONTHS_SHORT_ID.map((lbl, idx) => (
                    <th key={lbl} className="px-2.5 py-3 text-right font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectMonth(idx + 1);
                          setViewMode("quick");
                        }}
                        title={`Buka input cepat ${MONTHS_ID[idx]} ${data.year}`}
                        className="underline decoration-white/40 underline-offset-2 hover:decoration-white"
                      >
                        {lbl}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => {
                  const mMap = matrixLookup.map.get(m.id);
                  let rowSum = 0;
                  const isMuted =
                    m.status === "gabung_kk" || m.status === "almarhum";
                  return (
                    <tr
                      key={m.id}
                      className={`border-b border-hairline/70 ${
                        isMuted ? "bg-canvas/70 text-ink-muted" : "bg-surface text-ink"
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 px-3 py-2.5 font-medium ${
                          isMuted
                            ? "bg-canvas italic text-ink-muted"
                            : "bg-surface text-ink"
                        }`}
                      >
                        <span className="mr-1.5 font-mono text-[11px] text-ink-muted">
                          {m.member_number}.
                        </span>
                        {m.full_name}
                      </td>
                      {MONTHS_SHORT_ID.map((_, idx) => {
                        const val = mMap?.get(idx + 1) ?? 0;
                        rowSum += val;
                        return (
                          <td
                            key={idx}
                            className="px-2.5 py-2.5 text-right font-mono tabular-nums"
                          >
                            {val > 0 ? formatNumberId(val) : "-"}
                          </td>
                        );
                      })}
                      <td className="bg-subtle/50 px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {rowSum > 0 ? formatNumberId(rowSum) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand bg-subtle font-semibold text-ink">
                  <td className="sticky left-0 z-10 bg-subtle px-3 py-3">
                    Total Rincian {data.year}
                  </td>
                  {matrixLookup.monthTotals.map((t, idx) => (
                    <td
                      key={idx}
                      className="px-2.5 py-3 text-right font-mono tabular-nums"
                    >
                      {t > 0 ? formatNumberId(t) : "-"}
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-brand">
                    {formatNumberId(matrixLookup.grandTotal)}
                  </td>
                </tr>
                <tr className="bg-surface text-ink-muted">
                  <td className="sticky left-0 z-10 bg-surface px-3 py-2 text-[11px] italic">
                    Jumlah Penyetor Aktif
                  </td>
                  {matrixLookup.monthCounts.map((c, idx) => (
                    <td
                      key={idx}
                      className="px-2.5 py-2 text-center font-mono text-[11px] tabular-nums"
                    >
                      {c}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right text-[11px] font-semibold text-brand">
                    Sesuai
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Unsaved Changes Guard Modal */}
      {pendingSwitch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-switch-title"
        >
          <div className="w-full max-w-md rounded-lg border border-hairline bg-surface p-6">
            <h2
              id="unsaved-switch-title"
              className="font-serif text-xl font-medium text-ink"
            >
              Perubahan belum disimpan
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Anda memiliki {dirtyMemberIds.size} perubahan di{" "}
              <strong className="text-ink">
                {MONTHS_ID[selectedMonth - 1]} {data.year}
              </strong>{" "}
              yang belum disimpan. Pindah periode sekarang akan membatalkan
              perubahan tersebut.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSwitch(null)}
                className="min-h-11 rounded-md border border-hairline bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle"
              >
                Tetap di Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingSwitch;
                  setPendingSwitch(null);
                  if (target.type === "month") {
                    handleSelectMonth(target.month, true);
                  } else {
                    void loadYear(target.year);
                  }
                }}
                className="min-h-11 rounded-md bg-danger px-4 text-sm font-medium text-white hover:opacity-90"
              >
                Buang &amp; Pindah
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
