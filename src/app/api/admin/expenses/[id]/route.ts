import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { syncSubsequentFiscalYearOpenings } from "@/lib/data/ledger";
import { ExpenseInputSchema, formatRupiah } from "@/lib/domain/finance";
import { writeAuditLog } from "@/lib/audit";
import { removePrivateReceipt } from "@/lib/storage/receipts";

const IdSchema = z.string().uuid("ID pengeluaran tidak valid.");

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
    return NextResponse.json(
      { error: "ID pengeluaran tidak valid." },
      { status: 400 }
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

  const parsed = ExpenseInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data pengeluaran tidak valid.",
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const newYear = Number(input.expense_date.slice(0, 4));
  const supabase = createSupabaseAdminClient();

  try {
    const { data: existing } = await supabase
      .from("infaq_expenses")
      .select("id, year, amount, recipient, receipt_path")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Data pengeluaran tidak ditemukan." },
        { status: 404 }
      );
    }

    const oldYear = Number(existing.year);
    const yearsToCheck = Array.from(new Set([oldYear, newYear]));
    const { data: fyRows } = await supabase
      .from("fiscal_years")
      .select("year, is_closed")
      .in("year", yearsToCheck);

    const fyMap = new Map((fyRows ?? []).map((r) => [Number(r.year), r]));
    if (!fyMap.has(newYear)) {
      return NextResponse.json(
        { error: `Tahun buku ${newYear} belum terdaftar.` },
        { status: 400 }
      );
    }
    if (fyMap.get(oldYear)?.is_closed || fyMap.get(newYear)?.is_closed) {
      return NextResponse.json(
        { error: "Tahun buku sudah ditutup (arsip) sehingga tidak dapat diubah." },
        { status: 409 }
      );
    }

    const { data: cat } = await supabase
      .from("expense_categories")
      .select("id, name")
      .eq("id", input.category_id)
      .maybeSingle();

    if (!cat) {
      return NextResponse.json(
        { error: "Kategori pengeluaran tidak ditemukan." },
        { status: 400 }
      );
    }

    const { error: updErr } = await supabase
      .from("infaq_expenses")
      .update({
        expense_date: input.expense_date,
        category_id: input.category_id,
        amount: input.amount,
        recipient: input.recipient,
        description: input.description,
        receipt_path: input.receipt_path ?? null,
        is_receipt_public: input.is_receipt_public,
        is_historical_recap: input.is_historical_recap ?? false,
      })
      .eq("id", id);

    if (updErr) {
      console.error("[expenses PATCH]", updErr.message);
      return NextResponse.json(
        { error: "Gagal memperbarui pengeluaran." },
        { status: 500 }
      );
    }

    const oldPath = existing.receipt_path ? String(existing.receipt_path) : null;
    const nextPath = input.receipt_path ?? null;
    if (oldPath && oldPath !== nextPath) {
      await removePrivateReceipt(oldPath);
    }

    await syncSubsequentFiscalYearOpenings(Math.min(oldYear, newYear));

    await writeAuditLog({
      actorEmail: admin.email,
      action: "update",
      entityType: "infaq_expense",
      entityId: id,
      summary: `Ubah pengeluaran ${input.expense_date} (${cat.name}): ${formatRupiah(Number(existing.amount))} -> ${formatRupiah(input.amount)} (${input.recipient})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[expenses PATCH]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui pengeluaran." },
      { status: 500 }
    );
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
    return NextResponse.json(
      { error: "ID pengeluaran tidak valid." },
      { status: 400 }
    );
  }

  const supabase = createSupabaseAdminClient();

  try {
    const { data: existing } = await supabase
      .from("infaq_expenses")
      .select("id, year, expense_date, amount, recipient, receipt_path")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Data pengeluaran tidak ditemukan." },
        { status: 404 }
      );
    }

    const year = Number(existing.year);
    const { data: fy } = await supabase
      .from("fiscal_years")
      .select("is_closed")
      .eq("year", year)
      .maybeSingle();

    if (fy?.is_closed) {
      return NextResponse.json(
        { error: `Tahun buku ${year} sudah ditutup (arsip) sehingga tidak dapat dihapus.` },
        { status: 409 }
      );
    }

    const { error: delErr } = await supabase
      .from("infaq_expenses")
      .delete()
      .eq("id", id);

    if (delErr) {
      console.error("[expenses DELETE]", delErr.message);
      return NextResponse.json(
        { error: "Gagal menghapus pengeluaran." },
        { status: 500 }
      );
    }

    if (existing.receipt_path) {
      await removePrivateReceipt(String(existing.receipt_path));
    }

    await syncSubsequentFiscalYearOpenings(year);

    await writeAuditLog({
      actorEmail: admin.email,
      action: "delete",
      entityType: "infaq_expense",
      entityId: id,
      summary: `Hapus pengeluaran ${existing.expense_date} ${formatRupiah(Number(existing.amount))} (${existing.recipient})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[expenses DELETE]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus pengeluaran." },
      { status: 500 }
    );
  }
}
