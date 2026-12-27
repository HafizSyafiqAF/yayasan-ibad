import Link from "next/link";
import {
  House,
  UsersThree,
  Wallet,
  Receipt,
  GearSix,
  ClockCounterClockwise,
  Buildings,
  ChartBar,
} from "@phosphor-icons/react/dist/ssr";
import { LogoutButton } from "@/components/logout-button";
import { AdminMobileNav } from "@/components/admin-mobile-nav";

export type AdminNavKey =
  | "ringkasan"
  | "anggota"
  | "pemasukan"
  | "pengeluaran"
  | "pengaturan"
  | "audit";

interface AdminShellProps {
  active: AdminNavKey;
  adminEmail: string;
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  key: AdminNavKey;
  label: string;
  href: string;
  icon: typeof House;
}> = [
  { key: "ringkasan", label: "Ringkasan", href: "/admin", icon: House },
  { key: "pemasukan", label: "Pemasukan", href: "/admin/pemasukan", icon: Wallet },
  { key: "pengeluaran", label: "Pengeluaran", href: "/admin/pengeluaran", icon: Receipt },
  { key: "anggota", label: "Anggota", href: "/admin/anggota", icon: UsersThree },
  { key: "pengaturan", label: "Pengaturan", href: "/admin/pengaturan", icon: GearSix },
  { key: "audit", label: "Log Audit", href: "/admin/audit", icon: ClockCounterClockwise },
];

export function AdminShell({
  active,
  adminEmail,
  title,
  subtitle,
  headerAction,
  children,
}: AdminShellProps) {
  return (
    <div className="flex min-h-[100dvh] w-full flex-1 bg-canvas">
      {/* Desktop Savexa-Inspired Left Sidebar (lg+) */}
      <aside className="sticky top-0 hidden h-[100dvh] w-[260px] shrink-0 flex-col justify-between border-r border-hairline bg-subtle p-5 lg:flex">
        <div>
          <Link href="/admin" className="flex items-center gap-3 px-1">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
              <Buildings size={20} weight="regular" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold text-ink">
                Ibad el Rahman
              </p>
              <span className="mt-0.5 inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">
                Panel Pengurus
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navigasi Panel Pengurus"
            className="mt-7 space-y-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === active;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold transition-colors ${
                    isActive
                      ? "bg-brand text-white"
                      : "text-ink-secondary hover:bg-surface hover:text-ink"
                  }`}
                >
                  <Icon
                    size={20}
                    weight={isActive ? "fill" : "regular"}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 border-t border-hairline pt-4">
          <p className="truncate px-1 text-sm font-medium text-ink-secondary">
            {adminEmail}
          </p>
          <Link
            href="/"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-canvas"
          >
            <ChartBar size={18} weight="regular" aria-hidden="true" />
            <span>Portal Keluarga</span>
          </Link>
          <LogoutButton redirectTo="/admin/login" fullWidth />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile & Tablet Top Bar (< lg) */}
        <header className="sticky top-0 z-30 border-b border-hairline bg-surface/95 px-4 py-3 backdrop-blur-sm lg:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
            <Link href="/admin" className="flex min-h-11 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
                <Buildings size={20} weight="regular" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[15px] font-bold leading-tight text-ink">
                  Panel Pengurus
                </p>
                <p className="text-xs font-medium text-ink-muted">
                  Yayasan Ibad el Rahman
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-xl border border-hairline bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                Portal
              </Link>
              <LogoutButton redirectTo="/admin/login" />
            </div>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-4 pt-5 pb-28 sm:px-8 sm:pt-8 lg:pb-12">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
            <div>
              <h1 className="text-[22px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[28px]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-[15px] text-ink-secondary sm:text-base">
                  {subtitle}
                </p>
              )}
            </div>
            {headerAction && (
              <div className="flex items-center gap-2.5">{headerAction}</div>
            )}
          </div>

          <main className="mt-6 flex-1">{children}</main>
        </div>
      </div>

      {/* Mobile Senior-Friendly 4-Tab Bottom Nav */}
      <AdminMobileNav active={active} />
    </div>
  );
}
