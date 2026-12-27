import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { NewPasswordSchema } from "@/lib/domain/admin-auth";
import { writeAuditLog } from "@/lib/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Asal permintaan tidak diizinkan." },
      { status: 403, headers: NO_STORE }
    );
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "Sesi reset kata sandi tidak valid atau sudah kedaluwarsa. Minta tautan reset baru dari halaman Lupa Kata Sandi.",
      },
      { status: 401, headers: NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  const parsed = NewPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Kata sandi baru tidak valid.",
      },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      return NextResponse.json(
        { error: "Gagal menyimpan kata sandi baru. Coba minta tautan reset ulang." },
        { status: 400, headers: NO_STORE }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "settings",
      entityType: "admin_password",
      entityId: admin.id,
      summary: "Memperbarui kata sandi akun pengurus melalui tautan reset Gmail.",
    });

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan kata sandi baru." },
      { status: 500, headers: NO_STORE }
    );
  }
}
