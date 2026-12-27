"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, WarningCircle } from "@phosphor-icons/react";

export function FamilyPinForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function verifyPin(cleaned: string) {
    if (inFlightRef.current) return;

    if (cleaned.length !== 6) {
      setError("Masukkan 6 digit angka PIN Keluarga.");
      return;
    }

    inFlightRef.current = true;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/family-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: cleaned }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal memverifikasi PIN.");
        if (res.status === 401) {
          setPin("");
          inputRef.current?.focus();
        }
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  function handlePinChange(rawValue: string) {
    if (loading) return;
    const nextPin = rawValue.replace(/\D/g, "").slice(0, 6);
    setPin(nextPin);
    if (error && nextPin.length > 0) {
      setError(null);
    }
    if (nextPin.length === 6 && nextPin !== pin) {
      void verifyPin(nextPin);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "");
    await verifyPin(cleaned);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div>
        <label
          htmlFor="family-pin"
          className="mb-2 block text-[15px] font-semibold text-ink"
        >
          PIN Keluarga (6 digit)
        </label>
        <input
          ref={inputRef}
          id="family-pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          readOnly={loading}
          value={pin}
          onChange={(e) => handlePinChange(e.target.value)}
          placeholder="••••••"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "family-pin-error" : "family-pin-help"}
          className="h-[54px] w-full rounded-xl border border-border-strong bg-surface px-4 py-3 text-center font-mono text-[22px] font-semibold tracking-[0.45em] text-ink tabular-nums placeholder:tracking-[0.35em] placeholder:text-ink-muted/60 focus:border-brand focus:outline-none"
        />
        <p id="family-pin-help" className="mt-2.5 text-sm text-ink-muted">
          Otomatis diperiksa saat 6 digit terisi. Tanyakan PIN kepada Bendahara
          atau grup keluarga jika belum memiliki.
        </p>
      </div>

      {error && (
        <div
          id="family-pin-error"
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
        <span>{loading ? "Memeriksa PIN..." : "Buka Laporan Keuangan"}</span>
        <ArrowRight size={19} weight="regular" aria-hidden="true" />
      </button>
    </form>
  );
}
