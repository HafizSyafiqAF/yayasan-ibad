import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { listMembersWithBranches } from "@/lib/data/members";
import { MemberInputSchema, MEMBER_STATUS_LABEL } from "@/lib/domain/member";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai pengurus." },
      { status: 401 }
    );
  }

  try {
    const data = await listMembersWithBranches();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat data anggota.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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
    // Verify branch exists
    const { data: branch, error: branchErr } = await supabase
      .from("family_branches")
      .select("id")
      .eq("id", input.branch_id)
      .maybeSingle();

    if (branchErr || !branch) {
      return NextResponse.json(
        { error: "Cabang keluarga tidak ditemukan." },
        { status: 400 }
      );
    }

    // Verify paired member if provided
    const pairedId =
      input.status === "gabung_kk" ? (input.paired_with_member_id ?? null) : null;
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

    // Compute next member_number if omitted
    let memberNumber = input.member_number;
    if (!memberNumber) {
      const { data: maxRow } = await supabase
        .from("members")
        .select("member_number")
        .order("member_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      memberNumber = (maxRow?.member_number ? Number(maxRow.member_number) : 0) + 1;
    }

    const deathDate =
      input.status === "almarhum" ? (input.death_date ?? null) : null;

    const { data: created, error: insertErr } = await supabase
      .from("members")
      .insert({
        member_number: memberNumber,
        branch_id: input.branch_id,
        generation: input.generation,
        full_name: input.full_name,
        status: input.status,
        birth_date: input.birth_date ?? null,
        death_date: deathDate,
        paired_with_member_id: pairedId,
        sort_order: memberNumber,
      })
      .select("id, member_number, full_name, status")
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: `Nomor anggota ${memberNumber} sudah digunakan.` },
          { status: 409 }
        );
      }
      console.error("[members POST]", insertErr.code, insertErr.message);
      return NextResponse.json(
        { error: "Gagal menyimpan data anggota. Silakan coba lagi." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorEmail: admin.email,
      action: "create",
      entityType: "member",
      entityId: String(created.id),
      summary: `Menambah anggota #${created.member_number} ${created.full_name} (${MEMBER_STATUS_LABEL[input.status]})`,
    });

    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
