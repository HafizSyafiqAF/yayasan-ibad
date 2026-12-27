import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getAdminExpensesData } from "@/lib/data/expenses";
import { syncSubsequentFiscalYearOpenings } from "@/lib/data/ledger";
import { ExpenseInputSchema, formatRupiah } from "@/lib/domain/finance";
import { writeAuditLog } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai pengurus." },
      { status: 401 }
    );
  }

  const yearParam = request.nextUrl.searchParams.get("year");
  const parsedYear = yearParam ? Number(yearParam) : undefined;
  if (
    yearParam &&
    (!Number.isInteger(parsedYear) || parsedYear! < 2020 || parsedYear! > 2100)
  ) {
    return NextResponse.json({ error: "Parameter tahun tidak valid." }, { status: 400 });
  }

  try {
    const payload = await getAdminExpensesData(parsedYear);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat daftar pengeluaran." },
      { status: 500 }
    );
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
  const year = Number(input.expense_date.slice(0, 4));
  const supabase = createSupabaseAdminClient();

  try {
    const { data: fy } = await supabase
      .from("fiscal_years")
      .select("year, is_closed")
      .eq("year", year)
      .maybeSingle();

    if (!fy) {
      return NextResponse.json(
        {
          error: `Tahun buku ${year} belum terdaftar. Tambahkan tahun buku terlebih dahulu di Pengaturan.`,
        },
        { status: 400 }
      );
    }
    if (fy.is_closed) {
      return NextResponse.json(
        {
          error: `Tahun buku ${year} sudah ditutup (arsip) sehingga tidak dapat menambah pengeluaran.`,
        },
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

    const { data: created, error: insErr } = await supabase
      .from("infaq_expenses")
      .insert({
        expense_date: input.expense_date,
        category_id: input.category_id,
        amount: input.amount,
        recipient: input.recipient,
        description: input.description,
        receipt_path: input.receipt_path ?? null,
        is_receipt_public: input.is_receipt_public,
        is_historical_recap: input.is_historical_recap ?? false,
        created_by: admin.id,
      })
      .select("id")
      .single();

    if (insErr || !created) {
      console.error("[expenses POST]", insErr?.message);
      return NextResponse.json(
        { error: "Gagal menyimpan data pengeluaran." },
        { status: 500 }
      );
    }

    await syncSubsequentFiscalYearOpenings(year);

    await writeAuditLog({
      actorEmail: admin.email,
      action: "create",
      entityType: "infaq_expense",
      entityId: String(created.id),
      summary: `Catat pengeluaran ${input.expense_date} (${cat.name}) ${formatRupiah(input.amount)} untuk ${input.recipient}`,
    });

    return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
  } catch (err) {
    console.error("[expenses POST]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pengeluaran." },
      { status: 500 }
    );
  }
}
