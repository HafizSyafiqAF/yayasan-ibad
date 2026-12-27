"use client";

import { useMemo, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import type { AuditLogRecord } from "@/lib/data/settings";

interface AuditLogViewProps {
  logs: AuditLogRecord[];
}

const ACTION_LABELS: Record<string, { label: string; badgeClass: string }> = {
  create: { label: "Tambah", badgeClass: "bg-brand-soft text-brand" },
  update: { label: "Ubah", badgeClass: "bg-subtle text-ink" },
  delete: { label: "Hapus", badgeClass: "bg-danger-soft text-danger" },
  settings: {
    label: "Pengaturan",
    badgeClass: "bg-expense-soft text-expense",
  },
  migration: { label: "Migrasi", badgeClass: "bg-subtle text-ink-secondary" },
};

function formatTimestampWib(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(dt);
}

export function AuditLogView({ logs }: AuditLogViewProps) {
  const [actionFilter, setActionFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== "all" && log.action !== actionFilter) {
        return false;
      }
      if (
        q &&
        !log.summary.toLowerCase().includes(q) &&
        !log.actor_email.toLowerCase().includes(q) &&
        !log.entity_type.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, actionFilter, search]);

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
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
              placeholder="Cari ringkasan atau email pengurus..."
              aria-label="Cari catatan audit"
              className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter jenis aksi audit"
            className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          >
            <option value="all">Semua Aksi</option>
            <option value="create">Tambah</option>
            <option value="update">Ubah</option>
            <option value="delete">Hapus</option>
            <option value="settings">Pengaturan</option>
            <option value="migration">Migrasi</option>
          </select>
        </div>

        <p className="text-xs text-ink-muted">
          Menampilkan {filtered.length} dari {logs.length} catatan terbaru
        </p>
      </section>

      {filtered.length === 0 ? (
        <section className="rounded-lg border border-hairline bg-surface p-10 text-center text-sm text-ink-muted">
          Belum ada catatan perubahan yang cocok dengan filter ini.
        </section>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-lg border border-hairline bg-surface md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-brand bg-brand text-xs font-semibold text-white">
                    <th className="px-4 py-3">Waktu (WIB)</th>
                    <th className="px-4 py-3">Pengurus</th>
                    <th className="px-4 py-3">Aksi</th>
                    <th className="px-4 py-3">Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((log) => {
                    const meta = ACTION_LABELS[log.action] ?? {
                      label: log.action,
                      badgeClass: "bg-subtle text-ink-secondary",
                    };
                    return (
                      <tr
                        key={log.id}
                        className="border-b border-hairline/80 bg-surface last:border-b-0"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-ink-secondary">
                          {formatTimestampWib(log.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-secondary">
                          {log.actor_email}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-ink">
                          {log.summary}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((log) => {
              const meta = ACTION_LABELS[log.action] ?? {
                label: log.action,
                badgeClass: "bg-subtle text-ink-secondary",
              };
              return (
                <article
                  key={log.id}
                  className="rounded-lg border border-hairline bg-surface p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-ink-muted">
                      {formatTimestampWib(log.created_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink">{log.summary}</p>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    Oleh: {log.actor_email}
                  </p>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
