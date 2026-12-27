import Link from "next/link";
import {
  Wallet,
  Receipt,
  UsersThree,
  GearSix,
  ClockCounterClockwise,
  ArrowRight,
  CaretRight,
  Plus,
} from "@phosphor-icons/react/dist/ssr";
import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { listMembersWithBranches } from "@/lib/data/members";
import { getYearlyLedger, listFiscalYears } from "@/lib/data/ledger";
import { getPortalBalanceData } from "@/lib/data/portal";
import { selectPortalDisplayYear } from "@/lib/domain/portal";
import { formatRupiah, MONTHS_SHORT_ID } from "@/lib/domain/finance";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { PortalExportBar } from "@/components/portal-export-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Panel Pengurus",
};

export default async function AdminDashboardPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const [{ members }, fiscalYears] = await Promise.all([
    listMembersWithBranches(),
    listFiscalYears(),
  ]);

  const activeYear =
    selectPortalDisplayYear({ fiscalYears }) ??
    fiscalYears[fiscalYears.length - 1]?.year ??
    2026;
  const [{ ledger }, portalBalance] = await Promise.all([
    getYearlyLedger(activeYear),
    getPortalBalanceData(activeYear),
  ]);

  const activePayers = members.filter(
    (m) => m.status === "aktif" || m.status === "aktif_kk"
  ).length;

  const lastActiveMonth = ledger.months.reduce(
    (max, row) => (row.hasActivity ? row.month : max),
    0
  );
  const periodLabel =
    lastActiveMonth === 0
      ? `Tahun Buku ${activeYear}`
      : lastActiveMonth === 12
        ? `Jan - Des ${activeYear}`
        : `s.d. ${MONTHS_SHORT_ID[lastActiveMonth - 1]} ${activeYear}`;

  const modules = [
    {
      title: "Pemasukan Infaq",
      desc: `Total ${activeYear}: ${formatRupiah(ledger.totalIncome)}. Checklist bulanan (${activePayers} penyetor aktif) & Tabel 1 Tahun.`,
      icon: Wallet,
      iconBg: "bg-inflow-soft text-inflow",
      href: "/admin/pemasukan",
    },
    {
      title: "Pengeluaran Infaq",
      desc: `Total ${activeYear}: ${formatRupiah(ledger.totalExpense)}. Buku kas kumulatif beserta unggah foto bukti transfer.`,
      icon: Receipt,
      iconBg: "bg-expense-soft text-expense",
      href: "/admin/pengeluaran",
    },
    {
      title: "Anggota Keluarga",
      desc: `${members.length} anggota tercatat (${activePayers} penyetor aktif / KK). Kelola kelahiran, pernikahan, dan status KK.`,
      icon: UsersThree,
      iconBg: "bg-brand-soft text-brand",
      href: "/admin/anggota",
    },
    {
      title: "Pengaturan & Log Audit",
      desc: "Ubah penanda tangan laporan, ganti PIN Keluarga 6 digit, buka tahun buku baru, dan pantau log perubahan.",
      icon: GearSix,
      iconBg: "bg-subtle text-ink",
      href: "/admin/pengaturan",
    },
  ];

  return (
    <AdminShell
      active="ringkasan"
      adminEmail={admin.email}
      title="Ringkasan Pengurus"
      subtitle={`Posisi kas Tahun Buku ${activeYear} (${periodLabel}) dan pintasan operasional Bendahara.`}
      headerAction={
        <Link
          href="/admin/pemasukan"
          className="hidden min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span>Catat Pemasukan</span>
        </Link>
      }
    >
      <div className="space-y-6">
        {/* MOBILE SENIOR-FRIENDLY HOME (< md): 2-Tier Balance Card + 3 Clear Big Actions */}
        <div className="space-y-5 md:hidden">
          <div className="overflow-hidden rounded-[20px] border border-hairline bg-surface shadow-xs">
            <div className="bg-brand px-5 py-6 text-white">
              <p className="text-sm font-semibold text-[#D3E4DA]">
                Saldo Akhir Kas · {periodLabel}
              </p>
              <p className="mt-2 font-mono text-[30px] leading-tight font-bold tabular-nums">
                {formatRupiah(ledger.closingBalance)}
              </p>
            </div>
            <div className="grid grid-cols-2 divide-x divide-hairline bg-surface">
              <div className="px-4 py-4">
                <p className="text-sm font-medium text-ink-muted">
                  Pemasukan {activeYear}
                </p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-inflow">
                  {formatRupiah(ledger.totalIncome)}
                </p>
              </div>
              <div className="px-4 py-4">
                <p className="text-sm font-medium text-ink-muted">
                  Pengeluaran {activeYear}
                </p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-expense">
                  {formatRupiah(ledger.totalExpense)}
                </p>
              </div>
            </div>
          </div>

          {/* 3 Unmistakable Primary Actions */}
          <div className="space-y-3">
            <Link
              href="/admin/pemasukan"
              className="flex min-h-[72px] items-center justify-between gap-3 rounded-2xl bg-brand px-5 py-4 text-white transition-all hover:bg-brand-hover active:translate-y-px"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                  <Wallet size={22} weight="regular" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-bold">
                    Catat Pemasukan Bulan Ini
                  </p>
                  <p className="mt-0.5 text-sm text-[#D3E4DA]">
                    Checklist {activePayers} penyetor aktif
                  </p>
                </div>
              </div>
              <CaretRight
                size={20}
                weight="bold"
                className="shrink-0 text-[#D3E4DA]"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/admin/pengeluaran"
              className="card-editorial flex min-h-[72px] items-center justify-between gap-3 rounded-2xl px-5 py-4 transition-colors hover:border-border-strong"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-expense-soft text-expense">
                  <Receipt size={22} weight="regular" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-bold text-ink">
                    Catat Pengeluaran Baru
                  </p>
                  <p className="mt-0.5 text-sm text-ink-secondary">
                    Buku kas &amp; unggah foto bukti
                  </p>
                </div>
              </div>
              <CaretRight
                size={20}
                weight="bold"
                className="shrink-0 text-ink-muted"
                aria-hidden="true"
              />
            </Link>

            <PortalExportBar
              year={activeYear}
              view="balance"
              balanceData={portalBalance}
              includeAdminFullExcel
              mobileTriggerMode
            />
          </div>

          {/* 2 Clean Secondary Rows */}
          <div className="space-y-2.5 pt-1">
            <Link
              href="/admin/anggota"
              className="card-editorial flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle text-brand">
                  <UsersThree size={20} weight="regular" aria-hidden="true" />
                </span>
                <span className="text-[15px] font-bold text-ink">
                  Data Anggota Keluarga ({members.length})
                </span>
              </div>
              <CaretRight
                size={18}
                weight="bold"
                className="text-ink-muted"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/admin/pengaturan"
              className="card-editorial flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle text-ink">
                  <GearSix size={20} weight="regular" aria-hidden="true" />
                </span>
                <span className="text-[15px] font-bold text-ink">
                  Pengaturan Yayasan &amp; PIN
                </span>
              </div>
              <CaretRight
                size={18}
                weight="bold"
                className="text-ink-muted"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/admin/audit"
              className="card-editorial flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-subtle text-ink">
                  <ClockCounterClockwise
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-[15px] font-bold text-ink">
                  Log Audit Pengurus
                </span>
              </div>
              <CaretRight
                size={18}
                weight="bold"
                className="text-ink-muted"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>

        {/* DESKTOP VIEW (md+): Savexa 4-Col KPI Strip + Export Card + 2x2 Bento Modules */}
        <div className="hidden space-y-6 md:block">
          <section
            aria-label={`Posisi Kas ${activeYear}`}
            className="grid grid-cols-2 gap-4 xl:grid-cols-4"
          >
            <div className="card-editorial rounded-[20px] p-5">
              <p className="text-sm font-semibold text-ink-muted">
                Saldo Awal {activeYear}
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-ink-secondary">
                {formatRupiah(ledger.openingBalance)}
              </p>
            </div>
            <div className="card-editorial rounded-[20px] p-5">
              <p className="text-sm font-semibold text-ink-muted">
                Pemasukan {activeYear}
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-inflow">
                {formatRupiah(ledger.totalIncome)}
              </p>
            </div>
            <div className="card-editorial rounded-[20px] p-5">
              <p className="text-sm font-semibold text-ink-muted">
                Pengeluaran {activeYear}
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-expense">
                {formatRupiah(ledger.totalExpense)}
              </p>
            </div>
            <div className="rounded-[20px] bg-brand p-5 text-white">
              <p className="text-sm font-semibold text-[#CBE2D4]">
                Saldo Akhir Terkini
              </p>
              <p className="mt-2 font-mono text-[22px] font-bold tabular-nums text-white">
                {formatRupiah(ledger.closingBalance)}
              </p>
            </div>
          </section>

          <PortalExportBar
            year={activeYear}
            view="balance"
            balanceData={portalBalance}
            includeAdminFullExcel
          />

          {fiscalYears.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
              <span className="font-medium">Unduh Excel Lengkap tahun lain:</span>
              {fiscalYears
                .filter((fy) => fy.year !== activeYear)
                .map((fy) => (
                  <a
                    key={fy.year}
                    href={`/api/admin/export/excel?year=${fy.year}`}
                    className="inline-flex min-h-11 items-center rounded-xl border border-hairline bg-surface px-3.5 font-mono text-sm font-semibold text-ink hover:border-brand hover:text-brand"
                  >
                    Excel {fy.year}
                  </a>
                ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {modules.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.title} href={item.href} className="block">
                  <div className="card-editorial flex h-full flex-col justify-between rounded-[20px] p-6 transition-colors hover:border-border-strong">
                    <div>
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.iconBg}`}
                      >
                        <Icon size={22} weight="regular" aria-hidden="true" />
                      </div>
                      <h2 className="mt-4 text-lg font-bold text-ink">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 text-[15px] text-ink-secondary">
                        {item.desc}
                      </p>
                    </div>
                    <div className="mt-5 inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand">
                      <span>Buka Modul</span>
                      <ArrowRight size={17} weight="bold" aria-hidden="true" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
