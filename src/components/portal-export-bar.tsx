"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CaretRight,
  Check,
  Copy,
  FileXls,
  Image as ImageIcon,
  Printer,
  ShareNetwork,
  X,
} from "@phosphor-icons/react";
import type { PortalBalancePayload } from "@/lib/data/portal";
import { buildWhatsAppSummaryText } from "@/lib/export/whatsapp";
import { renderWhatsAppReportPng } from "@/lib/client/render-wa-card";

interface PortalExportBarProps {
  year: number;
  view: "balance" | "expenses";
  balanceData?: PortalBalancePayload;
  includeAdminFullExcel?: boolean;
  /** On mobile admin home, renders a single clear trigger button that opens a spacious sheet */
  mobileTriggerMode?: boolean;
}

export function PortalExportBar({
  year,
  view,
  balanceData,
  includeAdminFullExcel = false,
  mobileTriggerMode = false,
}: PortalExportBarProps) {
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<"png" | "share" | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen]);

  async function handleCopyWhatsApp() {
    if (!balanceData) return;
    setStatusMessage(null);
    const origin =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const text = buildWhatsAppSummaryText({
      ...balanceData,
      portalUrl: origin,
    });

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setStatusMessage("Teks ringkasan WA tersalin. Tinggal tempel di grup keluarga.");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setStatusMessage("Gagal menyalin teks ke clipboard.");
    }
  }

  async function handleDownloadPng() {
    if (!balanceData) return;
    setBusyAction("png");
    setStatusMessage(null);
    try {
      const blob = await renderWhatsAppReportPng(balanceData);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Laporan_Infaq_Yayasan_Ibad_el_Rahman_${balanceData.year}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage("Gambar laporan WA (PNG) berhasil diunduh.");
    } catch {
      setStatusMessage("Gagal membuat gambar laporan PNG.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleNativeShare() {
    if (!balanceData) return;
    setBusyAction("share");
    setStatusMessage(null);
    try {
      const blob = await renderWhatsAppReportPng(balanceData);
      const filename = `Laporan_Infaq_Yayasan_Ibad_el_Rahman_${balanceData.year}.png`;
      const file = new File([blob], filename, { type: "image/png" });
      const text = buildWhatsAppSummaryText({
        ...balanceData,
        portalUrl:
          typeof window !== "undefined" ? window.location.origin : undefined,
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Laporan Infaq ${balanceData.foundationName} ${balanceData.year}`,
          text,
          files: [file],
        });
        setStatusMessage("Laporan siap dibagikan.");
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatusMessage(
          "File PNG tersimpan di perangkat Anda. Silakan kirim ke grup WA."
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setStatusMessage("Gagal membuka menu bagikan.");
    } finally {
      setBusyAction(null);
    }
  }

  const buttonsBlock = (stacked: boolean) => (
    <div
      className={
        stacked
          ? "grid grid-cols-1 gap-2.5"
          : "flex flex-wrap items-center gap-2.5"
      }
    >
      {view === "balance" && balanceData && (
        <>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadPng}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-white transition-all hover:bg-brand-hover active:translate-y-px disabled:opacity-50"
          >
            <ImageIcon size={18} weight="regular" aria-hidden="true" />
            <span>
              {busyAction === "png" ? "Membuat Gambar..." : "Gambar WA (PNG)"}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleNativeShare}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-subtle disabled:opacity-50"
          >
            <ShareNetwork size={18} weight="regular" aria-hidden="true" />
            <span>
              {busyAction === "share" ? "Menyiapkan..." : "Bagikan WA"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-subtle"
          >
            {copied ? (
              <Check
                size={18}
                weight="bold"
                className="text-inflow"
                aria-hidden="true"
              />
            ) : (
              <Copy size={18} weight="regular" aria-hidden="true" />
            )}
            <span>{copied ? "Teks Tersalin" : "Salin Teks WA"}</span>
          </button>
        </>
      )}

      <Link
        href={`/laporan/cetak?year=${year}&view=${view}`}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-subtle"
      >
        <Printer size={18} weight="regular" aria-hidden="true" />
        <span>Cetak / PDF</span>
      </Link>

      <a
        href={`/api/portal/export/excel?year=${year}`}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-subtle"
      >
        <FileXls size={18} weight="regular" aria-hidden="true" />
        <span>Excel Keluarga</span>
      </a>

      {includeAdminFullExcel && (
        <a
          href={`/api/admin/export/excel?year=${year}`}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand-soft px-4 text-[15px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
        >
          <FileXls size={18} weight="regular" aria-hidden="true" />
          <span>Excel Lengkap</span>
        </a>
      )}
    </div>
  );

  if (mobileTriggerMode) {
    return (
      <>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand-soft px-5 py-4 text-left transition-colors hover:bg-[#dfece4]"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
              <ShareNetwork size={22} weight="regular" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-ink">
                  Bagikan &amp; Unduh Laporan {year}
                </span>
                <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-brand">
                  Khusus Pengurus
                </span>
              </div>
              <p className="mt-0.5 text-sm text-ink-secondary">
                Gambar WA, Teks WA, Cetak PDF, &amp; Excel
              </p>
            </div>
          </div>
          <CaretRight
            size={20}
            weight="bold"
            className="shrink-0 text-brand"
            aria-hidden="true"
          />
        </button>

        {sheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-sheet-title"
            onClick={() => setSheetOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-3 sm:items-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[20px] border border-hairline bg-surface p-5 shadow-lg"
            >
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-hairline pb-3.5">
                <div>
                  <h2
                    id="export-sheet-title"
                    className="text-lg font-bold text-ink"
                  >
                    Bagikan &amp; Unduh Laporan {year}
                  </h2>
                  <p className="mt-0.5 text-sm text-ink-secondary">
                    Pilih format laporan untuk grup WA atau arsip pengurus.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Tutup pilihan bagikan laporan"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-hairline text-ink-secondary hover:bg-subtle"
                >
                  <X size={20} weight="regular" aria-hidden="true" />
                </button>
              </div>

              {buttonsBlock(true)}

              {statusMessage && (
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3.5 rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm font-medium text-brand"
                >
                  {statusMessage}
                </p>
              )}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <section
      aria-label="Bagikan dan Unduh Laporan"
      className="card-editorial rounded-[20px] p-5"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-ink">
                Bagikan &amp; Unduh Laporan {year}
              </h2>
              <span className="rounded-full bg-brand-soft px-3 py-0.5 text-sm font-semibold text-brand">
                Khusus Pengurus
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-secondary">
              {view === "balance"
                ? "Kirim ringkasan rapi ke grup WA keluarga, cetak PDF resmi, atau unduh file Excel. Tidak tampil di akun keluarga."
                : "Cetak PDF resmi daftar pengeluaran atau unduh Excel Keluarga. Tidak tampil di akun keluarga."}
            </p>
          </div>
        </div>

        {buttonsBlock(false)}

        {statusMessage && (
          <p
            role="status"
            aria-live="polite"
            className="border-t border-hairline pt-3 text-sm font-semibold text-inflow"
          >
            {statusMessage}
          </p>
        )}
      </div>
    </section>
  );
}
