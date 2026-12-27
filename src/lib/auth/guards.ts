import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminEmail, isSupabaseConfigured } from "@/lib/env";
import { hasValidFamilySession } from "./family-session";

export interface AdminUser {
  id: string;
  email: string;
}

/**
 * Per-request memoized admin session lookup.
 * Short-circuits immediately when no Supabase Auth cookie (`sb-*`) is present.
 */
export const getCurrentAdmin = cache(async (): Promise<AdminUser | null> => {
  if (!isSupabaseConfigured()) return null;

  try {
    const cookieStore = await cookies();
    const hasSupabaseCookie = cookieStore
      .getAll()
      .some((c) => c.name.startsWith("sb-"));
    if (!hasSupabaseCookie) {
      return null;
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !isAdminEmail(user.email)) {
      return null;
    }

    return {
      id: user.id,
      email: user.email!,
    };
  } catch {
    return null;
  }
});

export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  return admin;
}

export const getPortalAccess = cache(
  async (): Promise<{
    isAuthorized: boolean;
    role: "admin" | "family" | null;
    adminEmail?: string;
  }> => {
    const admin = await getCurrentAdmin();
    if (admin) {
      return { isAuthorized: true, role: "admin", adminEmail: admin.email };
    }

    const familyOk = await hasValidFamilySession();
    if (familyOk) {
      return { isAuthorized: true, role: "family" };
    }

    return { isAuthorized: false, role: null };
  }
);
