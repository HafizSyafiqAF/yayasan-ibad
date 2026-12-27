import Link from "next/link";
import { Key } from "@phosphor-icons/react/dist/ssr";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { AdminResetPasswordForm } from "@/components/admin-reset-password-form";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Buat Kata Sandi Baru",
};

export default async function AdminResetSandiPage() {
  const admin = await getCurrentAdmin();

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-7 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-xs">
          <Key size={26} weight="regular" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold tracking-[0.06em] text-brand uppercase">
          Pemulihan Akun Pengurus
        </p>
        <h1 className="mt-1.5 text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink">
          Buat Kata Sandi Baru
        </h1>
        <p className="mt-2 text-base text-ink-secondary">
          Simpan kata sandi baru yang mudah diingat namun aman untuk akun
          pengurus Anda.
        </p>
      </div>

      <section className="card-editorial rounded-[20px] p-6 sm:p-8">
        <AdminResetPasswordForm
          initialHasSession={Boolean(admin)}
          adminEmail={admin?.email}
        />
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
