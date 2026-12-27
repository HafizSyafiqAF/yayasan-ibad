import Link from "next/link";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";
import { AdminResetRequestForm } from "@/components/admin-reset-request-form";

export const metadata = {
  title: "Lupa Kata Sandi Pengurus",
};

export default async function AdminLupaSandiPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const sp = await searchParams;
  const expiredLink = sp.expired === "1";

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-7 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface text-brand shadow-xs">
          <EnvelopeSimple size={28} weight="regular" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold tracking-[0.06em] text-brand uppercase">
          Pemulihan Akun Pengurus
        </p>
        <h1 className="mt-1.5 text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink">
          Lupa Kata Sandi
        </h1>
        <p className="mt-2 text-base text-ink-secondary">
          Masukkan username atau Gmail pengurus untuk menerima tautan buat kata
          sandi baru di Gmail Anda.
        </p>
      </div>

      <section className="card-editorial rounded-[20px] p-6 sm:p-8">
        <AdminResetRequestForm expiredLink={expiredLink} />
      </section>

      <footer className="mt-6 text-center">
        <Link
          href="/admin/login"
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[15px] font-semibold text-ink-secondary underline decoration-border-strong underline-offset-4 transition-colors hover:bg-subtle hover:text-ink"
        >
          Kembali ke Login Pengurus
        </Link>
      </footer>
    </main>
  );
}
