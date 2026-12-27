"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle,
  EnvelopeSimple,
  WarningCircle,
} from "@phosphor-icons/react";

interface AdminResetRequestFormProps {
  expiredLink?: boolean;
}

export function AdminResetRequestForm({
  expiredLink = false,
}: AdminResetRequestFormProps) {
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    expiredLink
      ? "Tautan atur ulang kata sandi sudah kedaluwarsa atau pernah dipakai. Silakan minta tautan baru di bawah ini."
      : null
  );
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSentMessage(null);

    if (identifier.trim().length < 3) {
      setError("Isi username atau alamat Gmail pengurus.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/admin-reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Gagal mengirim tautan reset kata sandi.");
        return;
      }
      setSentMessage(
        json.message ??
          "Jika akun pengurus terdaftar, tautan reset kata sandi telah dikirim ke Gmail terkait."
      );
      setIdentifier("");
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
          htmlFor="reset-identifier"
          className="mb-1.5 block text-[15px] font-semibold text-ink"
        >
          Username atau Gmail Pengurus
        </label>
        <input
          id="reset-identifier"
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="Contoh: bendahara atau nama@gmail.com"
          className="min-h-12 w-full rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-base text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
        />
        <p className="mt-2 text-sm text-ink-muted">
          Tautan pemulihan akan dikirim otomatis ke alamat Gmail yang terhubung
          dengan akun pengurus tersebut.
        </p>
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

      {sentMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#cde0d4] bg-brand-soft px-4 py-3 text-sm font-medium text-brand"
        >
          <CheckCircle
            size={20}
            weight="regular"
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{sentMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-base font-semibold text-white transition-all hover:bg-brand-hover active:translate-y-px disabled:opacity-60"
      >
        <EnvelopeSimple size={20} weight="regular" aria-hidden="true" />
        <span>
          {loading ? "Mengirim Tautan..." : "Kirim Tautan Reset ke Gmail"}
        </span>
      </button>
    </form>
  );
}
