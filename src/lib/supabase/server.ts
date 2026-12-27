import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "@/lib/env";

const realtimeTransport =
  typeof globalThis.WebSocket === "undefined"
    ? (WebSocket as unknown as typeof globalThis.WebSocket)
    : undefined;

export async function createSupabaseServerClient() {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) {
    throw new Error("Konfigurasi Supabase (URL/Anon Key) belum diatur.");
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    ...(realtimeTransport ? { realtime: { transport: realtimeTransport } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Component read-only context; cookie refresh happens in proxy.ts
        }
      },
    },
  });
}

export function createSupabaseAdminClient() {
  const { url } = getSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.includes("your-service-role-key")) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server."
    );
  }

  return createClient(url, serviceKey, {
    ...(realtimeTransport ? { realtime: { transport: realtimeTransport } } : {}),
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
