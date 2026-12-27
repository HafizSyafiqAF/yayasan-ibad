import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { getAdminEmails } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { AdminUsernamesUpdateSchema } from "@/lib/domain/admin-auth";
import { getAdminAccountProfiles } from "@/lib/auth/admin-usernames";
import { writeAuditLog } from "@/lib/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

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

  const parsed = AdminUsernamesUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Format username pengurus tidak valid.",
      },
      { status: 400, headers: NO_STORE }
    );
  }

  const allowedEmails = new Set(getAdminEmails());
  const nextMap: Record<string, string> = {};

  for (const acc of parsed.data.accounts) {
    if (!allowedEmails.has(acc.email)) {
      return NextResponse.json(
        { error: `Email ${acc.email} bukan akun pengurus terdaftar.` },
        { status: 400, headers: NO_STORE }
      );
    }
    if (acc.username) {
      nextMap[acc.username] = acc.email;
    }
  }

  try {
    const supabase = createSupabaseAdminClient();
    const now = new Date().toISOString();
    const { error } = await supabase.from("app_settings").upsert(
      {
        key: "admin_usernames",
        value: JSON.stringify(nextMap),
        updated_at: now,
      },
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json(
        { error: "Gagal menyimpan username pengurus." },
        { status: 500, headers: NO_STORE }
      );
    }

    const activeUsernames = Object.keys(nextMap);
    await writeAuditLog({
      actorEmail: admin.email,
      action: "settings",
      entityType: "admin_usernames",
      entityId: "admin_usernames",
      summary:
        activeUsernames.length > 0
          ? `Memperbarui username login pengurus: ${activeUsernames.join(", ")}.`
          : "Menghapus seluruh username login pengurus (kembali ke login email saja).",
    });

    const profiles = await getAdminAccountProfiles();
    return NextResponse.json(
      { admin_accounts: profiles },
      { headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan username pengurus." },
      { status: 500, headers: NO_STORE }
    );
  }
}
