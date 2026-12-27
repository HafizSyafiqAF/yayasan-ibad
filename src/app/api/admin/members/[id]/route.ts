import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { MemberInputSchema, MEMBER_STATUS_LABEL } from "@/lib/domain/member";
import { writeAuditLog } from "@/lib/audit";

const IdSchema = z.string().uuid("ID anggota tidak valid.");

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Asal permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai pengurus." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID anggota tidak valid." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = MemberInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data anggota tidak valid.",
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const supabase = createSupabaseAdminClient();

  try {
    const { data: existing, error: fetchErr } = await supabase
      .from("members")
      .select("id, member_number, full_name, status")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: branch } = await supabase
      .from("family_branches")
      .select("id")
      .eq("id", input.branch_id)
      .maybeSingle();
    if (!branch) {
      return NextResponse.json(
        { error: "Cabang keluarga tidak ditemukan." },
        { status: 400 }
      );
    }

    const pairedId =
      input.status === "gabung_kk" ? (input.paired_with_member_id ?? null) : null;
    if (pairedId === id) {
      return NextResponse.json(
        { error: "Anggota tidak dapat dipasangkan dengan dirinya sendiri." },
        { status: 400 }
      );
    }
    if (pairedId) {
      const { data: partner } = await supabase
        .from("members")
        .select("id")
        .eq("id", pairedId)
        .maybeSingle();
      if (!partner) {
        return NextResponse.json(
          { error: "Anggota pasangan KK tidak ditemukan." },
          { status: 400 }
        );
      }
    }

    const deathDate =
      input.status === "almarhum" ? (input.death_date ?? null) : null;

    const updatePayload: Record<string, unknown> = {
      branch_id: input.branch_id,
      generation: input.generation,
      full_name: input.full_name,
      status: input.status,
      birth_date: input.birth_date ?? null,
      death_date: deathDate,
      paired_with_member_id: pairedId,
    };
    if (input.member_number) {
      updatePayload.member_number = input.member_number;
      updatePayload.sort_order = input.member_number;
    }

    const { error: updateErr } = await supabase
      .from("members")
      .update(updatePayload)
      .eq("id", id);

    if (updateErr) {
      if (updateErr.code === "23505") {
        return NextResponse.json(
          { error: `Nomor anggota ${input.member_number} sudah digunakan.` },
          { status: 409 }
        );
      }
      console.error("[members PATCH]", updateErr.code, updateErr.message);
      return NextResponse.json(
        { error: "Gagal memperbarui data anggota. Silakan coba lagi." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "update",
      entityType: "member",
      entityId: id,
      summary: `Mengubah anggota #${input.member_number ?? existing.member_number} ${input.full_name} (status: ${MEMBER_STATUS_LABEL[input.status]})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat memperbarui.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json(
      { error: "Asal permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai pengurus." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID anggota tidak valid." }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();

  try {
    const { data: existing } = await supabase
      .from("members")
      .select("id, member_number, full_name")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    // Strict financial integrity guard: never delete members with transaction history
    const { count: txCount, error: txErr } = await supabase
      .from("infaq_incomes")
      .select("id", { count: "exact", head: true })
      .eq("member_id", id);

    if (txErr) {
      return NextResponse.json(
        { error: "Gagal memeriksa riwayat transaksi anggota." },
        { status: 500 }
      );
    }

    if ((txCount ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Anggota ini sudah memiliki riwayat transaksi infaq sehingga tidak dapat dihapus permanen. Ubah statusnya saja agar catatan keuangan tetap utuh.",
        },
        { status: 409 }
      );
    }

    // Prevent leaving an orphaned gabung_kk spouse pointing to deleted member
    const { count: pairedCount } = await supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("paired_with_member_id", id);

    if ((pairedCount ?? 0) > 0) {
      return NextResponse.json(
        {
          error:
            "Anggota ini masih menjadi pasangan KK anggota lain. Ubah status pasangan KK-nya terlebih dahulu sebelum menghapus.",
        },
        { status: 409 }
      );
    }

    const { error: delErr } = await supabase
      .from("members")
      .delete()
      .eq("id", id);

    if (delErr) {
      console.error("[members DELETE]", delErr.code, delErr.message);
      return NextResponse.json(
        { error: "Gagal menghapus anggota. Silakan coba lagi." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "delete",
      entityType: "member",
      entityId: id,
      summary: `Menghapus anggota #${existing.member_number} ${existing.full_name} (tanpa riwayat transaksi)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat menghapus.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
