"use client";

import { useState } from "react";
import {
  CheckCircle,
  Eye,
  EyeSlash,
  Lock,
  LockOpen,
  Plus,
  WarningCircle,
} from "@phosphor-icons/react";
import { formatRupiah } from "@/lib/domain/finance";
import type {
  AdminCategorySummary,
  AdminFiscalYearSummary,
  AdminSettingsPayload,
} from "@/lib/data/settings";

interface SettingsManagerProps {
  initialData: AdminSettingsPayload;
}

export function SettingsManager({ initialData }: SettingsManagerProps) {
  // 1. Foundation identity
  const [foundationName, setFoundationName] = useState(
    initialData.foundation_name
  );
  const [chairpersonName, setChairpersonName] = useState(
    initialData.chairperson_name
  );
  const [treasurerName, setTreasurerName] = useState(initialData.treasurer_name);
  const [savingIdentity, setSavingIdentity] = useState(false);

  // 2. Family PIN
  const [pinVersion, setPinVersion] = useState(initialData.family_pin_version);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [savingPin, setSavingPin] = useState(false);

  // 2b. Admin Login Usernames
  const [adminAccounts, setAdminAccounts] = useState(
    initialData.admin_accounts
  );
  const [savingUsernames, setSavingUsernames] = useState(false);

  // 3. Fiscal Years
  const [fiscalYears, setFiscalYears] = useState<AdminFiscalYearSummary[]>(
    initialData.fiscal_years
  );
  const maxExistingYear = fiscalYears.reduce(
    (max, fy) => Math.max(max, fy.year),
    new Date().getFullYear()
  );
  const [newYearInput, setNewYearInput] = useState(String(maxExistingYear + 1));
  const [newYearNotes, setNewYearNotes] = useState("");
  const [creatingYear, setCreatingYear] = useState(false);
  const [togglingYear, setTogglingYear] = useState<number | null>(null);

  // 4. Categories
  const [categories, setCategories] = useState<AdminCategorySummary[]>(
    initialData.categories
  );
  const [newCatName, setNewCatName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);
  const [togglingCatId, setTogglingCatId] = useState<string | null>(null);

  // Global feedback
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function showSuccess(msg: string) {
    setError(null);
    setNotice(msg);
  }

  function showError(msg: string) {
    setNotice(null);
    setError(msg);
  }

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setSavingIdentity(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          foundation_name: foundationName,
          chairperson_name: chairpersonName,
          treasurer_name: treasurerName,
        }),
      });
      const json = (await res.json()) as AdminSettingsPayload & {
        error?: string;
      };
      if (!res.ok) {
        showError(json.error ?? "Gagal menyimpan identitas yayasan.");
        return;
      }
      setFoundationName(json.foundation_name);
      setChairpersonName(json.chairperson_name);
      setTreasurerName(json.treasurer_name);
      showSuccess("Identitas yayasan dan penanda tangan laporan tersimpan.");
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setSavingIdentity(false);
    }
  }

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    setSavingPin(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_pin: newPin,
          confirm_pin: confirmPin,
          revoke_existing_sessions: revokeSessions,
        }),
      });
      const json = (await res.json()) as {
        family_pin_version?: string;
        error?: string;
      };
      if (!res.ok) {
        showError(json.error ?? "Gagal mengganti PIN Keluarga.");
        return;
      }
      if (json.family_pin_version) {
        setPinVersion(json.family_pin_version);
      }
      setNewPin("");
      setConfirmPin("");
      showSuccess(
        revokeSessions
          ? "PIN Keluarga diperbarui dan semua sesi lama telah dicabut."
          : "PIN Keluarga berhasil diperbarui."
      );
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setSavingPin(false);
    }
  }

  async function handleSaveUsernames(e: React.FormEvent) {
    e.preventDefault();
    setSavingUsernames(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings/usernames", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: adminAccounts }),
      });
      const json = (await res.json()) as {
        admin_accounts?: typeof adminAccounts;
        error?: string;
      };
      if (!res.ok) {
        showError(json.error ?? "Gagal menyimpan username pengurus.");
        return;
      }
      if (json.admin_accounts) {
        setAdminAccounts(json.admin_accounts);
      }
      showSuccess(
        "Username login pengurus tersimpan. Pengurus kini bisa masuk memakai username tersebut atau tetap dengan Gmail."
      );
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setSavingUsernames(false);
    }
  }

  async function handleCreateFiscalYear(e: React.FormEvent) {
    e.preventDefault();
    const targetYear = Number(newYearInput);
    setCreatingYear(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/fiscal-years", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: targetYear,
          notes: newYearNotes,
        }),
      });
      const json = (await res.json()) as {
        fiscal_year?: AdminFiscalYearSummary;
        error?: string;
      };
      if (!res.ok || !json.fiscal_year) {
        showError(json.error ?? "Gagal membuka tahun buku baru.");
        return;
      }
      const refreshRes = await fetch("/api/admin/settings", { cache: "no-store" });
      if (refreshRes.ok) {
        const refreshed = (await refreshRes.json()) as AdminSettingsPayload;
        setFiscalYears(refreshed.fiscal_years);
      } else {
        const nextList = [...fiscalYears, json.fiscal_year].sort(
          (a, b) => a.year - b.year
        );
        setFiscalYears(nextList);
      }
      setNewYearInput(String(json.fiscal_year.year + 1));
      setNewYearNotes("");
      showSuccess(
        `Tahun Buku ${json.fiscal_year.year} dibuka dengan saldo awal ${formatRupiah(json.fiscal_year.opening_balance)}.`
      );
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setCreatingYear(false);
    }
  }

  async function handleToggleFiscalYearClosed(fy: AdminFiscalYearSummary) {
    const nextClosed = !fy.is_closed;
    if (
      nextClosed &&
      !window.confirm(
        `Tutup Tahun Buku ${fy.year}? Setelah ditutup, transaksi pada tahun ${fy.year} tidak dapat diubah sampai dibuka kembali.`
      )
    ) {
      return;
    }

    setTogglingYear(fy.year);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/fiscal-years/${fy.year}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_closed: nextClosed }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showError(json.error ?? "Gagal mengubah status tahun buku.");
        return;
      }
      setFiscalYears((prev) =>
        prev.map((row) =>
          row.year === fy.year ? { ...row, is_closed: nextClosed } : row
        )
      );
      showSuccess(
        nextClosed
          ? `Tahun Buku ${fy.year} berhasil ditutup (terkunci).`
          : `Tahun Buku ${fy.year} dibuka kembali.`
      );
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setTogglingYear(null);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCat(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCatName }),
      });
      const json = (await res.json()) as {
        category?: AdminCategorySummary;
        error?: string;
      };
      if (!res.ok || !json.category) {
        showError(json.error ?? "Gagal menambah kategori pengeluaran.");
        return;
      }
      setCategories((prev) => [...prev, json.category!]);
      setNewCatName("");
      showSuccess(`Kategori "${json.category.name}" berhasil ditambahkan.`);
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleToggleCategory(cat: AdminCategorySummary) {
    const nextActive = !cat.is_active;
    setTogglingCatId(cat.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showError(json.error ?? "Gagal memperbarui kategori.");
        return;
      }
      setCategories((prev) =>
        prev.map((row) =>
          row.id === cat.id ? { ...row, is_active: nextActive } : row
        )
      );
      showSuccess(
        `Kategori "${cat.name}" ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`
      );
    } catch {
      showError("Tidak dapat terhubung ke server.");
    } finally {
      setTogglingCatId(null);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-[#cde0d4] bg-brand-soft px-4 py-3 text-sm text-brand"
        >
          <CheckCircle
            size={18}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{notice}</span>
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

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Section 1: Foundation Identity & Signatories */}
        <section className="rounded-lg border border-hairline bg-surface p-6">
          <h2 className="text-base font-semibold text-ink">
            Identitas &amp; Penanda Tangan Laporan
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Nama ini tampil di kop Portal Keluarga, gambar WA, cetak PDF, dan
            file Excel.
          </p>

          <form onSubmit={handleSaveIdentity} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="set-foundation"
                className="block text-xs font-medium text-ink-secondary"
              >
                Nama Yayasan
              </label>
              <input
                id="set-foundation"
                type="text"
                required
                value={foundationName}
                onChange={(e) => setFoundationName(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-chairperson"
                className="block text-xs font-medium text-ink-secondary"
              >
                Nama Ketua Yayasan
              </label>
              <input
                id="set-chairperson"
                type="text"
                required
                value={chairpersonName}
                onChange={(e) => setChairpersonName(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="set-treasurer"
                className="block text-xs font-medium text-ink-secondary"
              >
                Nama Bendahara
              </label>
              <input
                id="set-treasurer"
                type="text"
                required
                value={treasurerName}
                onChange={(e) => setTreasurerName(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingIdentity}
              className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
            >
              {savingIdentity ? "Menyimpan..." : "Simpan Identitas"}
            </button>
          </form>
        </section>

        {/* Section 2: Family PIN */}
        <section className="rounded-lg border border-hairline bg-surface p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Ganti PIN Keluarga (6 Digit)
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                PIN disimpan dalam bentuk hash acak dan tidak pernah disimpan
                sebagai teks biasa.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-subtle px-2.5 py-1 font-mono text-xs text-ink-secondary">
              Versi v{pinVersion}
            </span>
          </div>

          <form onSubmit={handleChangePin} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="set-new-pin"
                className="block text-xs font-medium text-ink-secondary"
              >
                PIN Baru (6 Digit Angka)
              </label>
              <div className="relative mt-1.5">
                <input
                  id="set-new-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) =>
                    setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Contoh: 246810"
                  className="min-h-11 w-full rounded-md border border-hairline bg-surface pr-12 pl-3.5 font-mono text-base tracking-[0.2em] text-ink focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                  className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-ink-muted hover:text-ink"
                >
                  {showPin ? (
                    <EyeSlash size={18} weight="regular" aria-hidden="true" />
                  ) : (
                    <Eye size={18} weight="regular" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="set-confirm-pin"
                className="block text-xs font-medium text-ink-secondary"
              >
                Ulangi PIN Baru
              </label>
              <input
                id="set-confirm-pin"
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                required
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="Ketik ulang 6 digit PIN"
                className="mt-1.5 min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 font-mono text-base tracking-[0.2em] text-ink focus:border-brand focus:outline-none"
              />
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink-secondary">
              <input
                type="checkbox"
                checked={revokeSessions}
                onChange={(e) => setRevokeSessions(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              <span>
                Keluarkan semua perangkat keluarga lama (wajib masukkan PIN
                baru)
              </span>
            </label>

            <button
              type="submit"
              disabled={savingPin || newPin.length !== 6 || confirmPin.length !== 6}
              className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
            >
              {savingPin ? "Memperbarui..." : "Perbarui PIN Keluarga"}
            </button>
          </form>
        </section>
      </div>

      {/* Section 2b: Admin Login Usernames */}
      <section className="card-editorial rounded-[20px] p-6">
        <h2 className="text-base font-bold text-ink">
          Username Login Pengurus
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Atur username singkat (misal <code className="font-mono font-semibold text-ink">bendahara</code> atau{" "}
          <code className="font-mono font-semibold text-ink">ketua</code>) agar mudah diketik saat masuk di HP. Alamat Gmail tetap terhubung untuk reset kata sandi jika lupa.
        </p>

        <form onSubmit={handleSaveUsernames} className="mt-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {adminAccounts.map((acc, idx) => (
              <div
                key={acc.email}
                className="rounded-2xl border border-hairline bg-canvas p-4"
              >
                <label
                  htmlFor={`admin-uname-${idx}`}
                  className="block text-sm font-semibold text-ink"
                >
                  Username untuk {acc.email}
                </label>
                <input
                  id={`admin-uname-${idx}`}
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={acc.username}
                  onChange={(e) => {
                    const cleaned = e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9._-]/g, "")
                      .slice(0, 30);
                    setAdminAccounts((prev) =>
                      prev.map((row) =>
                        row.email === acc.email
                          ? { ...row, username: cleaned }
                          : row
                      )
                    );
                  }}
                  placeholder="Contoh: bendahara (kosongkan jika hanya pakai Gmail)"
                  className="mt-2 min-h-12 w-full rounded-xl border border-border-strong bg-surface px-4 font-mono text-base text-ink placeholder:font-sans placeholder:text-sm placeholder:text-ink-muted focus:border-brand focus:outline-none"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingUsernames}
            className="inline-flex min-h-12 items-center rounded-xl bg-brand px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-50"
          >
            {savingUsernames ? "Menyimpan..." : "Simpan Username Pengurus"}
          </button>
        </form>
      </section>

      {/* Section 3: Fiscal Years */}
      <section className="rounded-lg border border-hairline bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Kelola Tahun Buku
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Membuka tahun buku baru otomatis membawa saldo akhir tahun
              sebelumnya sebagai saldo awal Januari.
            </p>
          </div>

          <form
            onSubmit={handleCreateFiscalYear}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="number"
              min={2020}
              max={2100}
              required
              aria-label="Tahun buku baru"
              value={newYearInput}
              onChange={(e) => setNewYearInput(e.target.value)}
              className="min-h-11 w-24 rounded-md border border-hairline bg-surface px-3 font-mono text-sm font-semibold text-ink focus:border-brand focus:outline-none"
            />
            <input
              type="text"
              placeholder="Catatan (opsional)"
              aria-label="Catatan tahun buku baru"
              value={newYearNotes}
              onChange={(e) => setNewYearNotes(e.target.value)}
              className="min-h-11 w-44 rounded-md border border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
            <button
              type="submit"
              disabled={creatingYear}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-brand px-3.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>{creatingYear ? "Membuka..." : "Buka Tahun Baru"}</span>
            </button>
          </form>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-hairline text-xs text-ink-muted">
                <th className="py-2.5 pr-4">Tahun</th>
                <th className="px-3 py-2.5 text-right">Saldo Awal</th>
                <th className="px-3 py-2.5 text-right">Pemasukan</th>
                <th className="px-3 py-2.5 text-right">Pengeluaran</th>
                <th className="px-3 py-2.5 text-right">Saldo Akhir</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {fiscalYears.map((fy) => (
                <tr
                  key={fy.year}
                  className="border-b border-hairline/70 last:border-b-0"
                >
                  <td className="py-3 pr-4 font-mono font-semibold text-ink">
                    {fy.year}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink-secondary">
                    {formatRupiah(fy.opening_balance)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-brand">
                    {formatRupiah(fy.total_income)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-expense">
                    {formatRupiah(fy.total_expense)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                    {formatRupiah(fy.closing_balance)}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        fy.is_closed
                          ? "bg-subtle text-ink-secondary"
                          : "bg-brand-soft text-brand"
                      }`}
                    >
                      {fy.is_closed ? "Tutup (Terkunci)" : "Aktif (Terbuka)"}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      disabled={togglingYear === fy.year}
                      onClick={() => handleToggleFiscalYearClosed(fy)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle disabled:opacity-50 sm:min-h-9"
                    >
                      {fy.is_closed ? (
                        <>
                          <LockOpen size={14} weight="regular" aria-hidden="true" />
                          <span>Buka Kembali</span>
                        </>
                      ) : (
                        <>
                          <Lock size={14} weight="regular" aria-hidden="true" />
                          <span>Tutup Buku</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: Expense Categories */}
      <section className="rounded-lg border border-hairline bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Kategori Pengeluaran
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Kategori nonaktif disembunyikan dari form input baru namun tetap
              menjaga riwayat transaksi lama.
            </p>
          </div>

          <form
            onSubmit={handleAddCategory}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              required
              placeholder="Nama kategori baru..."
              aria-label="Nama kategori pengeluaran baru"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="min-h-11 w-56 rounded-md border border-hairline bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
            <button
              type="submit"
              disabled={creatingCat || newCatName.trim().length < 2}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-brand px-3.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>{creatingCat ? "Menambah..." : "Tambah Kategori"}</span>
            </button>
          </form>
        </div>

        <ul className="mt-4 divide-y divide-hairline">
          {categories.map((cat) => (
            <li
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="text-sm font-medium text-ink">{cat.name}</p>
                <p className="text-xs text-ink-muted">
                  Dipakai pada {cat.usage_count} transaksi ·{" "}
                  {cat.is_active ? "Aktif" : "Nonaktif"}
                </p>
              </div>
              <button
                type="button"
                disabled={togglingCatId === cat.id}
                onClick={() => handleToggleCategory(cat)}
                className="inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink disabled:opacity-50 sm:min-h-9"
              >
                {cat.is_active ? "Nonaktifkan" : "Aktifkan"}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
