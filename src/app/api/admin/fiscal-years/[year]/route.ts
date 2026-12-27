import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { FiscalYearUpdateSchema } from "@/lib/domain/settings";
import { writeAuditLog } from "@/lib/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ year: string }> }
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

  const { year: yearParam } = await context.params;
  const year = Number(yearParam);
  if (!/^\d{4}$/.test(yearParam) || year < 2020 || year > 2100) {
    return NextResponse.json(
      { error: "Tahun buku tidak valid." },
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

  const parsed = FiscalYearUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tahun buku tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: before, error: beforeErr } = await supabase
      .from("fiscal_years")
      .select("year, is_closed, notes")
      .eq("year", year)
      .maybeSingle();

    if (beforeErr) {
      return NextResponse.json(
        { error: "Gagal membaca data tahun buku." },
        { status: 500, headers: NO_STORE }
      );
    }

    if (!before) {
      return NextResponse.json(
        { error: `Tahun buku ${year} tidak ditemukan.` },
        { status: 404, headers: NO_STORE }
      );
    }

    const patchPayload: Record<string, unknown> = {};
    if (parsed.data.is_closed !== undefined) {
      patchPayload.is_closed = parsed.data.is_closed;
    }
    if (parsed.data.notes !== undefined) {
      patchPayload.notes = parsed.data.notes;
    }

    const { error } = await supabase
      .from("fiscal_years")
      .update(patchPayload)
      .eq("year", year);

    if (error) {
      return NextResponse.json(
        { error: "Gagal memperbarui status tahun buku." },
        { status: 500, headers: NO_STORE }
      );
    }

    const changes: string[] = [];
    if (
      parsed.data.is_closed !== undefined &&
      parsed.data.is_closed !== before.is_closed
    ) {
      changes.push(parsed.data.is_closed ? "ditutup (terkunci)" : "dibuka kembali");
    }
    if (parsed.data.notes !== undefined && parsed.data.notes !== before.notes) {
      changes.push("catatan diperbarui");
    }

    if (changes.length > 0) {
      await writeAuditLog({
        actorEmail: admin.email,
        action: "settings",
        entityType: "fiscal_year",
        entityId: String(year),
        summary: `Tahun Buku ${year}: ${changes.join(", ")}.`,
      });
    }

    return NextResponse.json({ ok: true, year, ...patchPayload }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui tahun buku." },
      { status: 500, headers: NO_STORE }
    );
  }
}
