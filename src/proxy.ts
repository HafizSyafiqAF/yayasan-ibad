import { createServerClient } from "@supabase/ssr";
import WebSocket from "ws";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

const realtimeTransport =
  typeof globalThis.WebSocket === "undefined"
    ? (WebSocket as unknown as typeof globalThis.WebSocket)
    : undefined;

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) {
    return response;
  }

  // Skip remote Supabase Auth refresh completely when no Supabase session cookie exists
  // (e.g., all Family PIN portal requests and unauthenticated page loads).
  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  if (!hasSupabaseAuthCookie) {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    ...(realtimeTransport ? { realtime: { transport: realtimeTransport } } : {}),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh Supabase auth token only for requests carrying an active Supabase cookie
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
