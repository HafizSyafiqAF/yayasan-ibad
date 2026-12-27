import { formatRupiah, MONTHS_ID } from "../domain/finance";
import type { PortalMonthlyRow } from "../domain/portal";

export interface WhatsAppSummaryInput {
  year: number;
  foundationName: string;
  treasurerName: string;
  chairpersonName: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  months: PortalMonthlyRow[];
  portalUrl?: string;
}

export function getPeriodSubtitle(
  year: number,
  months: PortalMonthlyRow[]
): string {
  const active = months.filter((m) => m.hasActivity);
  if (active.length === 0) {
    return `Tahun Buku ${year} (Belum ada transaksi)`;
  }
  const last = active[active.length - 1];
  if (last.month === 12) {
    return `Tahun Buku ${year} (Januari - Desember ${year})`;
  }
  return `Tahun Buku ${year} (s.d. ${MONTHS_ID[last.month - 1]} ${year})`;
}

/**
 * Deterministic, privacy-safe WhatsApp summary text for the family group.
 * Never includes individual donor names or per-donor amounts.
 */
export function buildWhatsAppSummaryText(input: WhatsAppSummaryInput): string {
  const activeMonths = input.months.filter((m) => m.hasActivity);
  const lastActive = activeMonths[activeMonths.length - 1];
  const periodLabel = getPeriodSubtitle(input.year, input.months);

  const lines: string[] = [
    `*Laporan Infaq ${input.foundationName}*`,
    `Periode: ${periodLabel}`,
    "",
    `Saldo Awal ${input.year}: ${formatRupiah(input.openingBalance)}`,
    `Total Pemasukan: ${formatRupiah(input.totalIncome)}`,
    `Total Pengeluaran: ${formatRupiah(input.totalExpense)}`,
    `*Saldo Akhir Kas: ${formatRupiah(input.closingBalance)}*`,
  ];

  if (lastActive) {
    lines.push(
      "",
      `*Bulan Terakhir (${MONTHS_ID[lastActive.month - 1]} ${input.year}):*`,
      `• Pemasukan: ${formatRupiah(lastActive.income)}`,
      `• Pengeluaran: ${formatRupiah(lastActive.expense)}`
    );
    if (lastActive.expenseSummary) {
      lines.push(`• Catatan: ${lastActive.expenseSummary}`);
    }
  }

  lines.push("");
  if (input.portalUrl) {
    lines.push(
      `Rincian saldo, grafik, dan daftar pengeluaran lengkap: ${input.portalUrl}`
    );
  } else {
    lines.push(
      "Rincian saldo, grafik, dan bukti pengeluaran tersedia di Portal Keluarga."
    );
  }
  lines.push(
    `Bendahara: ${input.treasurerName} | Ketua: ${input.chairpersonName}`
  );

  return lines.join("\n");
}
