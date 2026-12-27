import Link from "next/link";
import { Database, CheckCircle } from "@phosphor-icons/react/dist/ssr";

export function SetupNotice() {
  const steps = [
    "Buat project baru di Supabase (region Singapore).",
    "Jalankan file supabase/migrations/001_initial_schema.sql di SQL Editor Supabase.",
    "Buat akun Bendahara / Ketua di menu Authentication -> Users pada Supabase.",
    "Salin .env.example menjadi .env.local lalu isi URL, Anon Key, Service Role Key, ADMIN_EMAILS, dan FAMILY_SESSION_SECRET.",
    "Muat ulang server Next.js (npm run dev).",
  ];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12">
      <section className="rounded-lg border border-hairline bg-surface p-7 sm:p-9">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-soft text-brand">
            <Database size={22} weight="regular" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wider text-brand uppercase">
              Yayasan Ibad el Rahman
            </p>
            <h1 className="font-serif text-2xl font-medium tracking-tight text-ink">
              Konfigurasi Supabase belum terhubung
            </h1>
          </div>
        </div>

        <p className="mb-6 text-sm leading-relaxed text-ink-secondary">
          Aplikasi sudah berjalan di lokal, namun environment variable Supabase
          belum terisi pada file{" "}
          <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink">
            web/.env.local
          </code>
          . Selesaikan lima langkah berikut untuk mengaktifkan database dan
          autentikasi:
        </p>

        <ol className="mb-7 space-y-3 border-t border-hairline pt-5">
          {steps.map((text, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-sm text-ink"
            >
              <CheckCircle
                size={18}
                weight="regular"
                className="mt-0.5 shrink-0 text-brand"
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                <strong className="font-medium text-ink">{idx + 1}.</strong>{" "}
                {text}
              </span>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-5">
          <Link
            href="/masuk"
            className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-hover"
          >
            Pratinjau Gerbang PIN Keluarga
          </Link>
          <Link
            href="/admin/login"
            className="inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle"
          >
            Pratinjau Login Pengurus
          </Link>
        </div>
      </section>
    </main>
  );
}
