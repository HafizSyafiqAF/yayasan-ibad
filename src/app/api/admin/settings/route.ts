import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { FoundationSettingsSchema } from "@/lib/domain/settings";
import { getAdminSettingsData } from "@/lib/data/settings";
import { writeAuditLog } from "@/lib/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses khusus pengurus yayasan." },
      { status: 401, headers: NO_STORE }
    );
  }

  try {
    const data = await getAdminSettingsData();
    return NextResponse.json(data, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat pengaturan yayasan." },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function PATCH(request: NextRequest) {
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

  const parsed = FoundationSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { foundation_name, chairperson_name, treasurer_name } = parsed.data;
    const now = new Date().toISOString();

    const { error } = await supabase.from("app_settings").upsert(
      [
        { key: "foundation_name", value: foundation_name, updated_at: now },
        { key: "chairperson_name", value: chairperson_name, updated_at: now },
        { key: "treasurer_name", value: treasurer_name, updated_at: now },
      ],
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json(
        { error: "Gagal menyimpan pengaturan yayasan." },
        { status: 500, headers: NO_STORE }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "settings",
      entityType: "app_settings",
      entityId: "foundation_profile",
      summary: `Memperbarui identitas yayasan: ${foundation_name} | Ketua: ${chairperson_name} | Bendahara: ${treasurer_name}`,
    });

    const updated = await getAdminSettingsData();
    return NextResponse.json(updated, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pengaturan." },
      { status: 500, headers: NO_STORE }
    );
  }
}
