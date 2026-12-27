import type { NextRequest } from "next/server";

/**
 * Defense-in-depth CSRF check for state-changing endpoints.
 * Ensures cross-site browser requests cannot trigger mutations even if cookies are sent.
 */
export function isTrustedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser / same-origin server calls may omit Origin
    return true;
  }

  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
