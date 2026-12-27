import Link from "next/link";
import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import { FamilyPinForm } from "@/components/family-pin-form";

export const metadata = {
  title: "Masuk Portal Keluarga",
};

export default function MasukPage() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center px-5 py-10">
      <div className="mb-7 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-xs">
          <LockSimple size={26} weight="regular" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold tracking-[0.06em] text-brand uppercase">
          Yayasan Ibad el Rahman
        </p>
        <h1 className="mt-1.5 text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">
          Laporan Keuangan Infaq
        </h1>
        <p className="mt-2 text-base text-ink-secondary">
          Portal transparansi saldo dan pengeluaran khusus keluarga besar.
        </p>
      </div>

      <section className="card-editorial rounded-[20px] p-6 sm:p-8">
        <FamilyPinForm />
      </section>

      <footer className="mt-6 text-center">
        <Link
          href="/admin/login"
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[15px] font-semibold text-brand underline decoration-border-strong underline-offset-4 transition-colors hover:bg-brand-soft hover:decoration-brand"
        >
          Pengurus yayasan? Masuk sebagai Bendahara / Ketua
        </Link>
      </footer>
    </main>
  );
}
