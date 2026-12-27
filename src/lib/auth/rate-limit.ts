import "server-only";
import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  consumeRateLimitWithFallback,
  extractClientIp,
  resetRateLimitWithFallback,
  type AuthRateLimitScope,
  type PersistentRateLimitBackend,
  type RateLimitRecord,
  type RateLimitResult,
} from "./rate-limit-core";

export { extractClientIp };
export type { AuthRateLimitScope, RateLimitResult };

interface RpcRateLimitRow {
  attempts?: unknown;
  reset_at?: unknown;
}

function getRateLimitPepper(): string {
  return process.env.FAMILY_SESSION_SECRET ?? "";
}

function createSupabaseRateLimitBackend(): PersistentRateLimitBackend | null {
  try {
    const supabase = createSupabaseAdminClient();

    return {
      async consumeAttempt(
        keyHash: string,
        windowSeconds: number
      ): Promise<RateLimitRecord | null> {
        const { data, error } = await supabase.rpc(
          "record_auth_rate_limit_attempt",
          {
            p_key_hash: keyHash,
            p_window_seconds: windowSeconds,
          }
        );

        if (error || !data) {
          return null;
        }

        const row = (Array.isArray(data) ? data[0] : data) as
          | RpcRateLimitRow
          | undefined;
        const attempts = Number(row?.attempts);
        const resetAtMs =
          typeof row?.reset_at === "string" ? Date.parse(row.reset_at) : NaN;

        if (!Number.isFinite(attempts) || !Number.isFinite(resetAtMs)) {
          return null;
        }

        return { attempts, resetAtMs };
      },

      async resetKey(keyHash: string): Promise<void> {
        await supabase
          .from("auth_rate_limits")
          .delete()
          .eq("key_hash", keyHash);
      },
    };
  } catch {
    return null;
  }
}

export async function consumeAuthRateLimit(
  scope: AuthRateLimitScope,
  request: NextRequest
): Promise<RateLimitResult> {
  const ip = extractClientIp(request.headers);
  const backend = createSupabaseRateLimitBackend();
  return consumeRateLimitWithFallback(scope, ip, backend, {
    pepper: getRateLimitPepper(),
  });
}

export async function resetAuthRateLimit(
  scope: AuthRateLimitScope,
  request: NextRequest
): Promise<void> {
  const ip = extractClientIp(request.headers);
  const backend = createSupabaseRateLimitBackend();
  await resetRateLimitWithFallback(scope, ip, backend, {
    pepper: getRateLimitPepper(),
  });
}
