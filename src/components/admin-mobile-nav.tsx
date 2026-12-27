"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  House,
  Wallet,
  Receipt,
  DotsThreeOutline,
  UsersThree,
  GearSix,
  ClockCounterClockwise,
  ChartBar,
  X,
  CaretRight,
} from "@phosphor-icons/react";
import type { AdminNavKey } from "@/components/admin-shell";

interface AdminMobileNavProps {
  active: AdminNavKey;
}

export function AdminMobileNav({ active }: AdminMobileNavProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const isMoreActive =
    active === "anggota" || active === "pengaturan" || active === "audit";

  return (
    <>
      <nav
        aria-label="Navigasi Mobile Panel Pengurus"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          <Link
            href="/admin"
            aria-current={active === "ringkasan" ? "page" : undefined}
            className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold ${
              active === "ringkasan" ? "text-brand" : "text-ink-muted"
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full ${
                active === "ringkasan" ? "bg-brand-soft text-brand" : ""
              }`}
            >
              <House
                size={22}
                weight={active === "ringkasan" ? "fill" : "regular"}
                aria-hidden="true"
              />
            </span>
            <span>Beranda</span>
          </Link>

          <Link
            href="/admin/pemasukan"
            aria-current={active === "pemasukan" ? "page" : undefined}
            className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold ${
              active === "pemasukan" ? "text-brand" : "text-ink-muted"
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full ${
                active === "pemasukan" ? "bg-brand-soft text-brand" : ""
              }`}
            >
              <Wallet
                size={22}
                weight={active === "pemasukan" ? "fill" : "regular"}
                aria-hidden="true"
              />
            </span>
            <span>Masuk</span>
          </Link>

          <Link
            href="/admin/pengeluaran"
            aria-current={active === "pengeluaran" ? "page" : undefined}
            className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold ${
              active === "pengeluaran" ? "text-brand" : "text-ink-muted"
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full ${
                active === "pengeluaran" ? "bg-brand-soft text-brand" : ""
              }`}
            >
              <Receipt
                size={22}
                weight={active === "pengeluaran" ? "fill" : "regular"}
                aria-hidden="true"
              />
            </span>
            <span>Keluar</span>
          </Link>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold ${
              isMoreActive ? "text-brand" : "text-ink-muted"
            }`}
          >
            <span
              className={`flex h-8 w-12 items-center justify-center rounded-full ${
                isMoreActive ? "bg-brand-soft text-brand" : ""
              }`}
            >
              <DotsThreeOutline
                size={22}
                weight={isMoreActive ? "fill" : "regular"}
                aria-hidden="true"
              />
            </span>
            <span>Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Spacious Senior-Friendly "Lainnya" Sheet */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-more-title"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-3 lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[20px] border border-hairline bg-surface p-5 shadow-lg"
          >
            <div className="mb-4 flex items-center justify-between border-b border-hairline pb-3.5">
              <h2 id="admin-more-title" className="text-lg font-bold text-ink">
                Menu Pengurus Lainnya
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu lainnya"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-hairline text-ink-secondary hover:bg-subtle"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  href: "/admin/anggota",
                  title: "Data Anggota Keluarga",
                  desc: "Kelola 35 anggota, cabang, dan status KK",
                  icon: UsersThree,
                  isActive: active === "anggota",
                },
                {
                  href: "/admin/pengaturan",
                  title: "Pengaturan & PIN Keluarga",
                  desc: "Ganti PIN 6 digit, penanda tangan, tahun buku",
                  icon: GearSix,
                  isActive: active === "pengaturan",
                },
                {
                  href: "/admin/audit",
                  title: "Log Audit Pengurus",
                  desc: "Riwayat perubahan transaksi dan pengaturan",
                  icon: ClockCounterClockwise,
                  isActive: active === "audit",
                },
                {
                  href: "/",
                  title: "Lihat Portal Keluarga",
                  desc: "Tampilan laporan transparansi untuk keluarga",
                  icon: ChartBar,
                  isActive: false,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                      item.isActive
                        ? "border-brand bg-brand-soft"
                        : "border-hairline bg-surface hover:bg-subtle"
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          item.isActive
                            ? "bg-brand text-white"
                            : "bg-subtle text-brand"
                        }`}
                      >
                        <Icon size={20} weight="regular" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[15px] font-bold text-ink">
                          {item.title}
                        </p>
                        <p className="text-sm text-ink-secondary">{item.desc}</p>
                      </div>
                    </div>
                    <CaretRight
                      size={18}
                      weight="bold"
                      className="shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
