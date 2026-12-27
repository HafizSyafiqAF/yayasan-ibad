"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  Eye,
  EyeSlash,
  WarningCircle,
} from "@phosphor-icons/react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

interface AdminResetPasswordFormProps {
  initialHasSession: boolean;
  adminEmail?: string;
}

export function AdminResetPasswordForm({
  initialHasSession,
  adminEmail,
}: AdminResetPasswordFormProps) {
  const router = useRouter();
  const [hasSession, setHasSession] = useState(initialHasSession);
  const [checkingHash, setCheckingHash] = useState(!initialHasSession);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Fallback for implicit hash recovery links (#access_token=...&type=recovery)
  useEffect(() => {
    if (initialHasSession) return;
    let active = true;
    async function checkHashRecovery() {
      try {
        const hash = window.location.hash;
        if (!hash) {
          if (active) setCheckingHash(false);
          return;
        }
        const params = new URLSearchParams(hash.replace(/^#/, ""));
        if (params.get("error")) {
          window.history.replaceState(null, "", window.location.pathname);
          if (active) setCheckingHash(false);
          return;
        }
        const accessToken = params.get("access_token");
        const refreshToken = params.get("refresh_token");
        if (accessToken && refreshToken) {
          const supabase = createSupabaseBrowserClient();
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!sessErr && active) {
            window.history.replaceState(null, "", window.location.pathname);
            setHasSession(true);
            router.refresh();
          }
        }
      } finally {
        if (active) setCheckingHash(false);
      }
    }
    void checkHashRecovery();
    return () => {
      active = false;
    };
  }, [initialHasSession, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/admin-update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          confirm_password: confirmPassword,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Gagal memperbarui kata sandi.");
        return;
      }

      setDone(true);
      setTimeout(() => {
        router.push("/admin");
        router.refresh();
      }, 1500);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  if (checkingHash) {
    return (
      <p className="py-6 text-center text-base text-ink-secondary">
        Memeriksa tautan reset kata sandi...
      </p>
    );
  }

  if (!hasSession) {
    return (
      <div className="space-y-4 text-center">
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#f5c2c2] bg-danger-soft px-4 py-3 text-left text-sm font-medium text-danger"
        >
          <WarningCircle
            size={20}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            Tautan reset kata sandi tidak valid atau sudah kedaluwarsa. Minta
            tautan baru lewat halaman Lupa Kata Sandi.
          </span>
        </div>
        <Link
          href="/admin/lupa-sandi"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-brand px-5 text-base font-semibold text-white hover:bg-brand-hover"
        >
          Minta Tautan Reset Baru
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-xl border border-[#cde0d4] bg-brand-soft px-4 py-4 text-sm font-semibold text-brand"
      >
        <CheckCircle
          size={20}
          weight="regular"
          className="mt-0.5 shrink-0"
          aria-hidden="true"
        />
        <span>
          Kata sandi baru berhasil disimpan. Membuka Panel Pengurus...
        </span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {adminEmail && (
        <p className="rounded-xl bg-subtle px-4 py-2.5 text-sm text-ink-secondary">
          Akun pengurus:{" "}
          <strong className="font-semibold text-ink">{adminEmail}</strong>
        </p>
      )}

      <div>
        <label
          htmlFor="new-password"
          className="mb-1.5 block text-[15px] font-semibold text-ink"
        >
          Kata Sandi Baru (minimal 8 karakter)
        </label>
        <div className="relative">
          <input
            id="new-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Buat kata sandi baru"
            className="min-h-12 w-full rounded-xl border border-border-strong bg-surface py-2.5 pr-12 pl-4 text-base text-ink focus:border-brand focus:outline-none"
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

      <div>
        <label
          htmlFor="confirm-new-password"
          className="mb-1.5 block text-[15px] font-semibold text-ink"
        >
          Ulangi Kata Sandi Baru
        </label>
        <input
          id="confirm-new-password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Ketik ulang kata sandi baru"
          className="min-h-12 w-full rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-base text-ink focus:border-brand focus:outline-none"
        />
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
        disabled={saving}
        className="flex min-h-12 w-full items-center justify-center rounded-xl bg-brand px-5 py-3 text-base font-semibold text-white transition-all hover:bg-brand-hover active:translate-y-px disabled:opacity-60"
      >
        {saving ? "Menyimpan Kata Sandi..." : "Simpan Kata Sandi Baru"}
      </button>
    </form>
  );
}
