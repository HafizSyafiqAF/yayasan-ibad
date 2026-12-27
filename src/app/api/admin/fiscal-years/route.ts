import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { FiscalYearCreateSchema } from "@/lib/domain/settings";
import { formatRupiah } from "@/lib/domain/finance";
import {
  getYearlyLedger,
  listFiscalYears,
  syncSubsequentFiscalYearOpenings,
} from "@/lib/data/ledger";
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

  const parsed = FiscalYearCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Tahun buku tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const existingYears = await listFiscalYears();
    const targetYear = parsed.data.year;

    if (existingYears.some((fy) => fy.year === targetYear)) {
      return NextResponse.json(
        { error: `Tahun buku ${targetYear} sudah terdaftar.` },
        { status: 409, headers: NO_STORE }
      );
    }

    // Carry forward closing balance from the latest preceding year
    const preceding = existingYears
      .filter((fy) => fy.year < targetYear)
      .sort((a, b) => b.year - a.year)[0];

    let openingBalance = 0;
    if (preceding) {
      const { ledger } = await getYearlyLedger(preceding.year);
      openingBalance = ledger.closingBalance;
    }

    const { error } = await supabase.from("fiscal_years").insert({
      year: targetYear,
      opening_balance: openingBalance,
      is_opening_locked: false,
      is_closed: false,
      notes: parsed.data.notes,
    });

    if (error) {
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        {
          error: isDuplicate
            ? `Tahun buku ${targetYear} sudah terdaftar.`
            : "Gagal membuka tahun buku baru.",
        },
        { status: isDuplicate ? 409 : 500, headers: NO_STORE }
      );
    }

    // Re-sync subsequent years if an intermediate year was inserted
    await syncSubsequentFiscalYearOpenings(targetYear);

    await writeAuditLog({
      actorEmail: admin.email,
      action: "create",
      entityType: "fiscal_year",
      entityId: String(targetYear),
      summary: `Membuka Tahun Buku ${targetYear} dengan saldo awal otomatis ${formatRupiah(openingBalance)}.`,
    });

    return NextResponse.json(
      {
        fiscal_year: {
          year: targetYear,
          opening_balance: openingBalance,
          closing_balance: openingBalance,
          total_income: 0,
          total_expense: 0,
          is_opening_locked: false,
          is_closed: false,
          notes: parsed.data.notes,
        },
      },
      { status: 201, headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuka tahun buku baru." },
      { status: 500, headers: NO_STORE }
    );
  }
}
