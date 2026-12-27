"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeSlash,
  WarningCircle,
} from "@phosphor-icons/react";

export function AdminLoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (identifier.trim().length < 3 || !password) {
      setError("Isi username atau email serta kata sandi pengurus.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk ke panel pengurus.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label
          htmlFor="admin-identifier"
          className="mb-1.5 block text-[15px] font-semibold text-ink"
        >
          Username atau Email Pengurus
        </label>
        <input
          id="admin-identifier"
          name="identifier"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="Contoh: bendahara atau nama@gmail.com"
          className="min-h-12 w-full rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-base text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="admin-password"
            className="block text-[15px] font-semibold text-ink"
          >
            Kata Sandi
          </label>
          <Link
            href="/admin/lupa-sandi"
            className="inline-flex min-h-9 items-center text-sm font-semibold text-brand underline decoration-border-strong underline-offset-4 hover:decoration-brand"
          >
            Lupa kata sandi?
          </Link>
        </div>
        <div className="relative">
          <input
            id="admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan kata sandi"
            className="min-h-12 w-full rounded-xl border border-border-strong bg-surface py-2.5 pr-12 pl-4 text-base text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={
              showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
            }
            className="absolute top-1/2 right-1.5 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink"
          >
            {showPassword ? (
              <EyeSlash size={20} weight="regular" aria-hidden="true" />
            ) : (
              <Eye size={20} weight="regular" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#f5c2c2] bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          <WarningCircle
            size={20}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-base font-semibold text-white transition-all hover:bg-brand-hover active:translate-y-px disabled:opacity-60"
      >
        <span>{loading ? "Memverifikasi..." : "Masuk Panel Pengurus"}</span>
        <ArrowRight size={19} weight="regular" aria-hidden="true" />
      </button>
    </form>
  );
}
