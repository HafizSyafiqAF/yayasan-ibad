import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { hashPin } from "@/lib/auth/pin-crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  ChangeFamilyPinSchema,
  nextPinVersion,
} from "@/lib/domain/settings";
import { writeAuditLog } from "@/lib/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak diizinkan." },
      { status: 403, headers: NO_STORE }
    );
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses khusus pengurus yayasan." },
      { status: 401, headers: NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  const parsed = ChangeFamilyPinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format PIN tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: verRow, error: verErr } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "family_pin_version")
      .maybeSingle();

    if (verErr) {
      return NextResponse.json(
        { error: "Gagal membaca versi PIN saat ini." },
        { status: 500, headers: NO_STORE }
      );
    }

    const currentVersion = String(verRow?.value ?? "1");
    const targetVersion = parsed.data.revoke_existing_sessions
      ? nextPinVersion(currentVersion)
      : currentVersion;

    const newHash = hashPin(parsed.data.new_pin);
    const now = new Date().toISOString();

    const { error } = await supabase.from("app_settings").upsert(
      [
        { key: "family_pin_hash", value: newHash, updated_at: now },
        { key: "family_pin_version", value: targetVersion, updated_at: now },
      ],
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json(
        { error: "Gagal memperbarui PIN Keluarga." },
        { status: 500, headers: NO_STORE }
      );
    }

    // NEVER record the raw PIN value in audit logs
    await writeAuditLog({
      actorEmail: admin.email,
      action: "settings",
      entityType: "family_pin",
      entityId: `v${targetVersion}`,
      summary: parsed.data.revoke_existing_sessions
        ? `Mengganti PIN Keluarga dan mencabut semua sesi lama (versi PIN: ${targetVersion}).`
        : `Mengganti PIN Keluarga tanpa mencabut sesi lama (versi PIN: ${targetVersion}).`,
    });

    return NextResponse.json(
      { ok: true, family_pin_version: targetVersion },
      { headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui PIN Keluarga." },
      { status: 500, headers: NO_STORE }
    );
  }
}
