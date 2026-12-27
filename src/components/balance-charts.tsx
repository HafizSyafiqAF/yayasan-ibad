"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { formatRupiah, MONTHS_SHORT_ID } from "@/lib/domain/finance";
import {
  formatAxisCompact,
  getMonthFullLabel,
  type PortalMonthlyRow,
} from "@/lib/domain/portal";

interface BalanceChartsProps {
  year: number;
  months: PortalMonthlyRow[];
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    fullLabel?: string;
  };
}

function EditorialTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const visible = payload.filter(
    (entry) => typeof entry.value === "number" && Number.isFinite(entry.value)
  );
  if (visible.length === 0) return null;

  const title = visible[0]?.payload?.fullLabel ?? label;

  return (
    <div className="rounded-xl border border-hairline bg-surface px-4 py-3 text-sm shadow-sm">
      <p className="mb-2 font-bold text-ink">{title}</p>
      <div className="space-y-1.5">
        {visible.map((item) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-5"
          >
            <span className="flex items-center gap-2 font-medium text-ink-secondary">
              <span
                className="inline-block h-3 w-3 rounded-xs"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span className="font-mono font-bold tabular-nums text-ink">
              {formatRupiah(item.value ?? 0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BalanceCharts({ year, months }: BalanceChartsProps) {
  const [chartTab, setChartTab] = useState<"saldo" | "aruskas">("saldo");

  const lastActiveMonth = months.reduce(
    (max, m) => (m.hasActivity ? m.month : max),
    0
  );

  const chartData = months.map((m) => ({
    month: m.month,
    name: MONTHS_SHORT_ID[m.month - 1],
    fullLabel: getMonthFullLabel(m.month, year),
    Pemasukan: m.hasActivity ? m.income : null,
    Pengeluaran: m.hasActivity ? m.expense : null,
    "Saldo Akhir": m.hasActivity ? m.closingBalance : null,
  }));

  const hasAnyActivity = months.some((m) => m.hasActivity);

  return (
    <section className="card-editorial rounded-[20px] p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink sm:text-[17px]">
            {chartTab === "saldo"
              ? `Perkembangan Saldo Infaq ${year}`
              : `Arus Kas Bulanan ${year}`}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {chartTab === "saldo"
              ? "Posisi saldo kas di akhir setiap bulan berjalan (bulan terakhir disorot hijau tua)"
              : "Perbandingan pemasukan dan pengeluaran per bulan (Rupiah)"}
          </p>
        </div>

        {/* Spacious Senior-Friendly Segmented Switch */}
        <div
          role="tablist"
          aria-label="Jenis grafik keuangan"
          className="inline-flex rounded-xl bg-subtle p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={chartTab === "saldo"}
            onClick={() => setChartTab("saldo")}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
              chartTab === "saldo"
                ? "bg-brand text-white"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Grafik Saldo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartTab === "aruskas"}
            onClick={() => setChartTab("aruskas")}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
              chartTab === "aruskas"
                ? "bg-brand text-white"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Masuk vs Keluar
          </button>
        </div>
      </div>

      {!hasAnyActivity ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-hairline bg-canvas px-4 text-center text-sm font-medium text-ink-muted">
          Belum ada transaksi tercatat pada tahun {year}. Grafik tampil otomatis
          setelah transaksi pertama dicatat.
        </div>
      ) : chartTab === "saldo" ? (
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height={256} minWidth={0}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#E4E6E1"
                strokeDasharray="0"
              />
              <XAxis
                dataKey="name"
                axisLine={{ stroke: "#CFD3CC" }}
                tickLine={false}
                tick={{ fill: "#474E49", fontSize: 12, fontWeight: 500 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={60}
                tickFormatter={formatAxisCompact}
                tick={{ fill: "#525954", fontSize: 12, fontWeight: 500 }}
              />
              <Tooltip
                cursor={{ fill: "#EEF0EC" }}
                content={<EditorialTooltip />}
              />
              <Bar
                dataKey="Saldo Akhir"
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.month}
                    fill={
                      entry.month === lastActiveMonth ? "#132A1E" : "#D8DDD6"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height={256} minWidth={0}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid
                vertical={false}
                stroke="#E4E6E1"
                strokeDasharray="0"
              />
              <XAxis
                dataKey="name"
                axisLine={{ stroke: "#CFD3CC" }}
                tickLine={false}
                tick={{ fill: "#474E49", fontSize: 12, fontWeight: 500 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={58}
                tickFormatter={formatAxisCompact}
                tick={{ fill: "#525954", fontSize: 12, fontWeight: 500 }}
              />
              <Tooltip
                cursor={{ fill: "#EEF0EC" }}
                content={<EditorialTooltip />}
              />
              <Legend
                verticalAlign="top"
                align="left"
                iconType="square"
                iconSize={11}
                wrapperStyle={{ fontSize: "13px", paddingBottom: "10px" }}
              />
              <Bar
                dataKey="Pemasukan"
                fill="#132A1E"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
              <Bar
                dataKey="Pengeluaran"
                fill="#B45309"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
