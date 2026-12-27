"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "@phosphor-icons/react";

interface PrintReportToolbarProps {
  year: number;
  view: "balance" | "expenses";
}

export function PrintReportToolbar({ year, view }: PrintReportToolbarProps) {
  const backHref =
    view === "expenses" ? `/pengeluaran?year=${year}` : `/?year=${year}`;
  const switchHref =
    view === "expenses"
      ? `/laporan/cetak?year=${year}&view=balance`
      : `/laporan/cetak?year=${year}&view=expenses`;

  return (
    <div className="print:hidden card-editorial mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-subtle"
        >
          <ArrowLeft size={17} weight="regular" aria-hidden="true" />
          <span>Kembali</span>
        </Link>
        <Link
          href={switchHref}
          className="inline-flex min-h-11 items-center rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink-secondary hover:bg-subtle hover:text-ink"
        >
          {view === "expenses"
            ? "Lihat Versi Balance Infaq"
            : "Lihat Versi Daftar Pengeluaran"}
        </Link>
      </div>

      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-hover"
      >
        <Printer size={18} weight="regular" aria-hidden="true" />
        <span>Cetak / Simpan PDF</span>
      </button>
    </div>
  );
}
