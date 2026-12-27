export interface SecurityHeader {
  key: string;
  value: string;
}

export interface BuildSecurityHeadersOptions {
  isProduction: boolean;
  supabaseUrl?: string | null;
}

export function resolveSupabaseCspOrigin(supabaseUrl?: string | null): string {
  const raw = supabaseUrl?.trim();
  if (raw && !raw.includes("your-project-ref")) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Fallback to Supabase HTTPS wildcard when URL is malformed
    }
  }
  return "https://*.supabase.co";
}

export function buildContentSecurityPolicy({
  isProduction,
  supabaseUrl,
}: BuildSecurityHeadersOptions): string {
  const supabaseOrigin = resolveSupabaseCspOrigin(supabaseUrl);
  const scriptSrc = isProduction
    ? "'self' 'unsafe-inline'"
    : "'self' 'unsafe-inline' 'unsafe-eval'";

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabaseOrigin}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseOrigin}`,
    "worker-src 'self'",
    "manifest-src 'self'",
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

export function buildSecurityHeaders(
  options: BuildSecurityHeadersOptions
): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
  ];

  if (options.isProduction) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  return headers;
}
