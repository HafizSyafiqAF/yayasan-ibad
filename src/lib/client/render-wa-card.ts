"use client";

import { formatNumberId, formatRupiah, MONTHS_ID } from "@/lib/domain/finance";
import type { PortalBalancePayload } from "@/lib/data/portal";
import { getPeriodSubtitle } from "@/lib/export/whatsapp";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a crisp, WhatsApp-ready editorial PNG report card at 2x resolution
 * directly in the browser using native HTML5 Canvas (zero external dependencies).
 * Strictly shows aggregate monthly balances only — never individual donor details.
 */
export async function renderWhatsAppReportPng(
  data: PortalBalancePayload
): Promise<Blob> {
  const activeMonths = data.months.filter((m) => m.hasActivity);
  const displayRows = activeMonths.length > 0 ? activeMonths : data.months.slice(0, 1);

  const width = 1080;
  const padX = 56;
  const cardX = padX;
  const cardW = width - padX * 2;
  const rowH = 58;
  const tableHeaderH = 54;
  const totalRowH = 64;
  const headerBlockH = 210;
  const kpiBlockH = 278;
  const tableBlockH =
    66 + tableHeaderH + displayRows.length * rowH + totalRowH;
  const footerBlockH = 116;
  const height =
    48 + headerBlockH + 28 + kpiBlockH + 28 + tableBlockH + 28 + footerBlockH + 48;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pembuatan gambar.");
  }

  ctx.scale(scale, scale);

  const fontSans =
    '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const fontDisplay =
    '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const fontMono =
    '"Geist Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';

  // Background alabaster canvas
  ctx.fillStyle = "#F5F6F3";
  ctx.fillRect(0, 0, width, height);

  // Header Savexa deep forest-pine band
  let y = 48;
  drawRoundedRect(ctx, cardX, y, cardW, headerBlockH, 20);
  ctx.fillStyle = "#132A1E";
  ctx.fill();

  ctx.fillStyle = "#CBE2D4";
  ctx.font = `600 20px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText(data.foundationName.toUpperCase(), cardX + 42, y + 62, cardW - 84);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 42px ${fontDisplay}`;
  ctx.fillText(
    `Laporan Keuangan Infaq ${data.year}`,
    cardX + 42,
    y + 124,
    cardW - 84
  );

  ctx.fillStyle = "#DCE9E1";
  ctx.font = `500 22px ${fontSans}`;
  ctx.fillText(
    getPeriodSubtitle(data.year, data.months),
    cardX + 42,
    y + 168,
    cardW - 84
  );

  // KPI Card
  y += headerBlockH + 28;
  drawRoundedRect(ctx, cardX, y, cardW, kpiBlockH, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#E4E6E1";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Primary Saldo Akhir highlight
  ctx.fillStyle = "#132A1E";
  ctx.font = `700 20px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText("SALDO AKHIR KAS YAYASAN", cardX + 42, y + 54);

  ctx.fillStyle = "#141715";
  ctx.font = `700 54px ${fontMono}`;
  ctx.fillText(formatRupiah(data.closingBalance), cardX + 42, y + 120);

  // Divider inside KPI card
  ctx.strokeStyle = "#E4E6E1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 42, y + 150);
  ctx.lineTo(cardX + cardW - 42, y + 150);
  ctx.stroke();

  // 3 sub-metrics
  const colW = (cardW - 84) / 3;
  const subMetrics = [
    {
      label: `SALDO AWAL ${data.year}`,
      value: formatRupiah(data.openingBalance),
      color: "#474E49",
    },
    {
      label: "TOTAL PEMASUKAN",
      value: formatRupiah(data.totalIncome),
      color: "#15803D",
    },
    {
      label: "TOTAL PENGELUARAN",
      value: formatRupiah(data.totalExpense),
      color: "#B45309",
    },
  ];

  subMetrics.forEach((metric, idx) => {
    const mx = cardX + 42 + idx * colW;
    ctx.fillStyle = "#525954";
    ctx.font = `600 17px ${fontSans}`;
    ctx.textAlign = "left";
    ctx.fillText(metric.label, mx, y + 194);

    ctx.fillStyle = metric.color;
    ctx.font = `700 28px ${fontMono}`;
    ctx.fillText(metric.value, mx, y + 236, colW - 14);
  });

  // Monthly Table Card
  y += kpiBlockH + 28;
  drawRoundedRect(ctx, cardX, y, cardW, tableBlockH, 20);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = "#E4E6E1";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#141715";
  ctx.font = `700 23px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText(`Rekapitulasi Bulanan ${data.year} (Rupiah)`, cardX + 36, y + 43);

  // Table header band
  const tblY = y + 66;
  ctx.fillStyle = "#132A1E";
  ctx.fillRect(cardX + 1, tblY, cardW - 2, tableHeaderH);

  const colBulanX = cardX + 36;
  const colInX = cardX + 485;
  const colOutX = cardX + 715;
  const colSaldoX = cardX + cardW - 36;

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 19px ${fontSans}`;
  ctx.textAlign = "left";
  ctx.fillText("Bulan", colBulanX, tblY + 34);
  ctx.textAlign = "right";
  ctx.fillText("Pemasukan", colInX, tblY + 34);
  ctx.fillText("Pengeluaran", colOutX, tblY + 34);
  ctx.fillText("Saldo Akhir", colSaldoX, tblY + 34);

  // Table rows
  let rowY = tblY + tableHeaderH;
  displayRows.forEach((m, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = "#F5F6F3";
      ctx.fillRect(cardX + 1, rowY, cardW - 2, rowH);
    }

    ctx.strokeStyle = "#E4E6E1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 1, rowY + rowH);
    ctx.lineTo(cardX + cardW - 1, rowY + rowH);
    ctx.stroke();

    const textY = rowY + 37;
    ctx.textAlign = "left";
    ctx.fillStyle = "#141715";
    ctx.font = `600 21px ${fontSans}`;
    ctx.fillText(MONTHS_ID[m.month - 1], colBulanX, textY);

    ctx.textAlign = "right";
    ctx.font = `600 21px ${fontMono}`;
    ctx.fillStyle = m.income > 0 ? "#15803D" : "#525954";
    ctx.fillText(m.income > 0 ? formatNumberId(m.income) : "-", colInX, textY);

    ctx.fillStyle = m.expense > 0 ? "#B45309" : "#525954";
    ctx.fillText(
      m.expense > 0 ? formatNumberId(m.expense) : "-",
      colOutX,
      textY
    );

    ctx.fillStyle = "#141715";
    ctx.font = `700 21px ${fontMono}`;
    ctx.fillText(
      m.hasActivity ? formatNumberId(m.closingBalance) : "-",
      colSaldoX,
      textY
    );

    rowY += rowH;
  });

  // Total footer row
  ctx.fillStyle = "#EEF0EC";
  ctx.fillRect(cardX + 1, rowY, cardW - 2, totalRowH - 1);

  ctx.strokeStyle = "#132A1E";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 1, rowY);
  ctx.lineTo(cardX + cardW - 1, rowY);
  ctx.stroke();

  const totTextY = rowY + 41;
  ctx.textAlign = "left";
  ctx.fillStyle = "#141715";
  ctx.font = `700 22px ${fontSans}`;
  ctx.fillText(`Total ${data.year}`, colBulanX, totTextY);

  ctx.textAlign = "right";
  ctx.font = `700 22px ${fontMono}`;
  ctx.fillStyle = "#15803D";
  ctx.fillText(formatNumberId(data.totalIncome), colInX, totTextY);

  ctx.fillStyle = "#B45309";
  ctx.fillText(formatNumberId(data.totalExpense), colOutX, totTextY);

  ctx.fillStyle = "#141715";
  ctx.fillText(formatNumberId(data.closingBalance), colSaldoX, totTextY);

  // Footer officer box
  y += tableBlockH + 28;
  ctx.textAlign = "left";
  ctx.fillStyle = "#474E49";
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText(
    `Bendahara: ${data.treasurerName}   ·   Ketua: ${data.chairpersonName}`,
    cardX + 8,
    y + 38,
    cardW - 16
  );
  ctx.fillStyle = "#525954";
  ctx.font = `500 18px ${fontSans}`;
  ctx.fillText(
    "Rekap transparansi resmi internal keluarga. Rincian per donatur dijaga kerahasiaannya.",
    cardX + 8,
    y + 74,
    cardW - 16
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal merender gambar laporan."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}
