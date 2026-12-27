import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getAdminIncomesData } from "@/lib/data/incomes";
import { syncSubsequentFiscalYearOpenings } from "@/lib/data/ledger";
import {
  BatchIncomeSchema,
  formatRupiah,
  MONTHS_ID,
} from "@/lib/domain/finance";
import { writeAuditLog } from "@/lib/audit";
import { removePrivateReceipt } from "@/lib/storage/receipts";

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
    const payload = await getAdminIncomesData(parsedYear);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat data pemasukan." },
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

  const parsed = BatchIncomeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data pemasukan tidak valid.",
      },
      { status: 400 }
    );
  }

  const { year, month, entries, switch_from_historical } = parsed.data;
  const supabase = createSupabaseAdminClient();

  try {
    // 1. Check fiscal year exists and is open
    const { data: fy, error: fyErr } = await supabase
      .from("fiscal_years")
      .select("year, is_closed")
      .eq("year", year)
      .maybeSingle();

    if (fyErr || !fy) {
      return NextResponse.json(
        { error: `Tahun buku ${year} tidak ditemukan.` },
        { status: 404 }
      );
    }
    if (fy.is_closed) {
      return NextResponse.json(
        {
          error: `Tahun buku ${year} sudah ditutup (arsip) sehingga tidak dapat diubah.`,
        },
        { status: 409 }
      );
    }

    // 2. Deduplicate entries by member_id & verify all member_ids exist (when entries provided)
    const dedupMap = new Map(entries.map((e) => [e.member_id, e]));
    const uniqueEntries = Array.from(dedupMap.values());
    const memberIds = uniqueEntries.map((e) => e.member_id);

    if (memberIds.length > 0) {
      const { data: existingMembers, error: mErr } = await supabase
        .from("members")
        .select("id")
        .in("id", memberIds);

      if (mErr) {
        console.error("[incomes POST members]", mErr.message);
        return NextResponse.json(
          { error: "Gagal memverifikasi daftar anggota." },
          { status: 500 }
        );
      }

      const validIds = new Set((existingMembers ?? []).map((m) => String(m.id)));
      if (validIds.size !== memberIds.length) {
        return NextResponse.json(
          { error: "Terdapat anggota yang tidak terdaftar di database." },
          { status: 400 }
        );
      }

      // 3. Read existing rows for cleanup of replaced/removed receipt files
      const { data: prevRows } = await supabase
        .from("infaq_incomes")
        .select("member_id, receipt_path")
        .eq("year", year)
        .eq("month", month)
        .in("member_id", memberIds);

      const prevReceiptByMember = new Map(
        (prevRows ?? []).map((r) => [
          String(r.member_id),
          r.receipt_path ? String(r.receipt_path) : null,
        ])
      );

      const toUpsert = uniqueEntries
        .filter((e) => e.amount > 0)
        .map((e) => ({
          member_id: e.member_id,
          year,
          month,
          amount: e.amount,
          paid_at: e.paid_at ?? null,
          note: e.note ?? "",
          receipt_path: e.receipt_path ?? null,
          created_by: admin.id,
        }));

      const toDeleteMemberIds = uniqueEntries
        .filter((e) => e.amount === 0)
        .map((e) => e.member_id);

      if (toUpsert.length > 0) {
        const { error: upErr } = await supabase
          .from("infaq_incomes")
          .upsert(toUpsert, { onConflict: "member_id,year,month" });
        if (upErr) {
          console.error("[incomes POST upsert]", upErr.message);
          return NextResponse.json(
            { error: "Gagal menyimpan data pemasukan." },
            { status: 500 }
          );
        }
      }

      if (toDeleteMemberIds.length > 0) {
        const { error: delErr } = await supabase
          .from("infaq_incomes")
          .delete()
          .eq("year", year)
          .eq("month", month)
          .in("member_id", toDeleteMemberIds);
        if (delErr) {
          console.error("[incomes POST delete]", delErr.message);
          return NextResponse.json(
            { error: "Gagal menghapus baris pemasukan yang dibatalkan." },
            { status: 500 }
          );
        }
      }

      // Cleanup replaced or deleted receipts in storage
      for (const entry of uniqueEntries) {
        const oldPath = prevReceiptByMember.get(entry.member_id);
        const nextPath = entry.amount > 0 ? (entry.receipt_path ?? null) : null;
        if (oldPath && oldPath !== nextPath) {
          await removePrivateReceipt(oldPath);
        }
      }
    }

    // 4. Handle historical override transition if requested explicitly
    if (typeof switch_from_historical === "boolean") {
      await supabase
        .from("monthly_income_overrides")
        .update({ use_override: !switch_from_historical })
        .eq("year", year)
        .eq("month", month);
    }

    // 5. Carry forward updated closing balance to subsequent fiscal years
    await syncSubsequentFiscalYearOpenings(year);

    // 6. Compute new monthly total for audit summary
    const { data: monthRows } = await supabase
      .from("infaq_incomes")
      .select("amount")
      .eq("year", year)
      .eq("month", month);

    const newMonthTotal = (monthRows ?? []).reduce(
      (sum, r) => sum + Number(r.amount),
      0
    );
    const payerCount = (monthRows ?? []).filter((r) => Number(r.amount) > 0).length;

    await writeAuditLog({
      actorEmail: admin.email,
      action: "update",
      entityType: "infaq_incomes",
      entityId: `${year}-${String(month).padStart(2, "0")}`,
      summary: `Simpan pemasukan ${MONTHS_ID[month - 1]} ${year}: ${payerCount} penyetor, total rincian ${formatRupiah(newMonthTotal)}`,
    });

    return NextResponse.json({
      ok: true,
      monthTotal: newMonthTotal,
      payerCount,
    });
  } catch (err) {
    console.error("[incomes POST]", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pemasukan." },
      { status: 500 }
    );
  }
}
