import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { CategoryCreateSchema } from "@/lib/domain/settings";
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

  const parsed = CategoryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Nama kategori tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: existing } = await supabase
      .from("expense_categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);

    const nextOrder =
      existing && existing.length > 0 ? Number(existing[0].sort_order) + 1 : 1;

    const { data: created, error } = await supabase
      .from("expense_categories")
      .insert({
        name: parsed.data.name,
        is_active: true,
        sort_order: nextOrder,
      })
      .select("id, name, is_active, sort_order")
      .single();

    if (error) {
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        {
          error: isDuplicate
            ? "Nama kategori tersebut sudah terdaftar."
            : "Gagal menambah kategori pengeluaran.",
        },
        { status: isDuplicate ? 409 : 500, headers: NO_STORE }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "create",
      entityType: "expense_category",
      entityId: String(created.id),
      summary: `Menambah kategori pengeluaran "${created.name}".`,
    });

    return NextResponse.json(
      {
        category: {
          id: String(created.id),
          name: String(created.name),
          is_active: Boolean(created.is_active),
          sort_order: Number(created.sort_order),
          usage_count: 0,
        },
      },
      { status: 201, headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menambah kategori." },
      { status: 500, headers: NO_STORE }
    );
  }
}
