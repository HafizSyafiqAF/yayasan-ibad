import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { CategoryUpdateSchema } from "@/lib/domain/settings";
import { writeAuditLog } from "@/lib/audit";

const IdSchema = z.string().uuid("ID kategori tidak valid.");
const NO_STORE = { "Cache-Control": "no-store, private" };

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "ID kategori tidak valid." },
      { status: 400, headers: NO_STORE }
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

  const parsed = CategoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data kategori tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: before, error: beforeErr } = await supabase
      .from("expense_categories")
      .select("id, name, is_active")
      .eq("id", id)
      .maybeSingle();

    if (beforeErr) {
      return NextResponse.json(
        { error: "Gagal membaca data kategori pengeluaran." },
        { status: 500, headers: NO_STORE }
      );
    }

    if (!before) {
      return NextResponse.json(
        { error: "Kategori pengeluaran tidak ditemukan." },
        { status: 404, headers: NO_STORE }
      );
    }

    // Prevent deactivating the last active category
    if (parsed.data.is_active === false && before.is_active) {
      const { count, error: countErr } = await supabase
        .from("expense_categories")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true);

      if (countErr) {
        return NextResponse.json(
          { error: "Gagal memverifikasi kategori aktif." },
          { status: 500, headers: NO_STORE }
        );
      }

      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Minimal satu kategori pengeluaran harus tetap aktif." },
          { status: 400, headers: NO_STORE }
        );
      }
    }

    const patchPayload: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) patchPayload.name = parsed.data.name;
    if (parsed.data.is_active !== undefined) {
      patchPayload.is_active = parsed.data.is_active;
    }

    const { data: updated, error } = await supabase
      .from("expense_categories")
      .update(patchPayload)
      .eq("id", id)
      .select("id, name, is_active, sort_order")
      .single();

    if (error) {
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        {
          error: isDuplicate
            ? "Nama kategori tersebut sudah dipakai."
            : "Gagal memperbarui kategori pengeluaran.",
        },
        { status: isDuplicate ? 409 : 500, headers: NO_STORE }
      );
    }

    const changes: string[] = [];
    if (parsed.data.name !== undefined && parsed.data.name !== before.name) {
      changes.push(`nama "${before.name}" -> "${parsed.data.name}"`);
    }
    if (
      parsed.data.is_active !== undefined &&
      parsed.data.is_active !== before.is_active
    ) {
      changes.push(parsed.data.is_active ? "diaktifkan" : "dinonaktifkan");
    }

    if (changes.length > 0) {
      await writeAuditLog({
        actorEmail: admin.email,
        action: "update",
        entityType: "expense_category",
        entityId: id,
        summary: `Memperbarui kategori "${updated.name}": ${changes.join(", ")}.`,
      });
    }

    return NextResponse.json(
      {
        category: {
          id: String(updated.id),
          name: String(updated.name),
          is_active: Boolean(updated.is_active),
          sort_order: Number(updated.sort_order),
        },
      },
      { headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui kategori." },
      { status: 500, headers: NO_STORE }
    );
  }
}
