"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SignOut } from "@phosphor-icons/react";

interface LogoutButtonProps {
  redirectTo?: string;
  label?: string;
  fullWidth?: boolean;
}

export function LogoutButton({
  redirectTo = "/masuk",
  label = "Keluar",
  fullWidth = false,
}: LogoutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-4 py-2 text-[15px] font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:bg-subtle hover:text-ink active:translate-y-px disabled:opacity-50 ${
        fullWidth ? "w-full" : ""
      }`}
    >
      <SignOut size={18} weight="regular" aria-hidden="true" />
      <span>{loading ? "Keluar..." : label}</span>
    </button>
  );
}
