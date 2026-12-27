import Link from "next/link";
import {
  ChartBar,
  Receipt,
  ShieldCheck,
  Buildings,
} from "@phosphor-icons/react/dist/ssr";
import { LogoutButton } from "@/components/logout-button";

export type PortalNavKey = "laporan" | "pengeluaran";

interface PortalShellProps {
  active: PortalNavKey;
  role: "admin" | "family";
  foundationName: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

const PORTAL_NAV: Array<{
  key: PortalNavKey;
  label: string;
  mobileLabel: string;
  href: string;
  icon: typeof ChartBar;
}> = [
  {
    key: "laporan",
    label: "Laporan Keuangan",
    mobileLabel: "Laporan",
    href: "/",
    icon: ChartBar,
  },
  {
    key: "pengeluaran",
    label: "Daftar Pengeluaran",
    mobileLabel: "Pengeluaran",
    href: "/pengeluaran",
    icon: Receipt,
  },
];

export function PortalShell({
  active,
  role,
  foundationName,
  title,
  subtitle,
  children,
}: PortalShellProps) {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 pt-4 pb-24 sm:px-6 sm:pt-6 md:pb-12">
      {/* Top Floating Pill Navigation Bar (Raxon + Savexa inspired) */}
      <header className="card-editorial rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand Monogram */}
          <Link href="/" className="flex min-h-11 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
              <Buildings size={20} weight="regular" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">
                {foundationName}
              </p>
              <p className="text-xs font-medium text-ink-muted">
                Portal Transparansi Keluarga
              </p>
            </div>
          </Link>

          {/* Desktop Center Pill Navigation */}
          <nav
            aria-label="Navigasi Portal Keluarga"
            className="hidden items-center gap-1 rounded-full bg-subtle p-1 md:flex"
          >
            {PORTAL_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === active;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2 text-[15px] font-semibold transition-colors ${
                    isActive
                      ? "bg-brand text-white"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  <Icon size={18} weight="regular" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls (Always labeled for senior clarity) */}
          <div className="flex items-center gap-2">
            {role === "admin" && (
              <Link
                href="/admin"
                className="hidden min-h-11 items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex"
              >
                <ShieldCheck size={18} weight="regular" aria-hidden="true" />
                <span>Panel Pengurus</span>
              </Link>
            )}
            <LogoutButton redirectTo="/masuk" />
          </div>
        </div>
      </header>

      {/* Page Title Band */}
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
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
      </div>

      <main className="mt-5 flex-1">{children}</main>

      {/* Mobile Bottom Navigation Bar (Spacious, Senior-Readable 68px) */}
      <nav
        aria-label="Navigasi Mobile Portal Keluarga"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        <div
          className={`mx-auto grid max-w-md ${
            role === "admin" ? "grid-cols-3" : "grid-cols-2"
          }`}
        >
          {PORTAL_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = item.key === active;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold transition-colors ${
                  isActive ? "text-brand" : "text-ink-muted"
                }`}
              >
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full ${
                    isActive ? "bg-brand-soft text-brand" : ""
                  }`}
                >
                  <Icon
                    size={22}
                    weight={isActive ? "fill" : "regular"}
                    aria-hidden="true"
                  />
                </span>
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
          {role === "admin" && (
            <Link
              href="/admin"
              className="flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-semibold text-ink-muted"
            >
              <span className="flex h-8 w-12 items-center justify-center rounded-full">
                <ShieldCheck size={22} weight="regular" aria-hidden="true" />
              </span>
              <span>Pengurus</span>
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
