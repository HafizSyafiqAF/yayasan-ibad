import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getPortalAccess } from "@/lib/auth/guards";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { ExpenseReceiptPathSchema } from "@/lib/domain/finance";
import { createReceiptSignedUrl } from "@/lib/storage/receipts";

const ExpenseIdSchema = z.string().uuid("ID pengeluaran tidak valid.");
const NO_STORE = { "Cache-Control": "no-store, private" };

/**
 * Issues a short-lived signed URL ONLY for public expense receipts (is_receipt_public = true).
 * Never accepts raw storage paths so private income receipts or private medical receipts cannot be accessed.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ expenseId: string }> }
) {
  const access = await getPortalAccess();
  if (!access.isAuthorized) {
    return NextResponse.json(
      { error: "Silakan masukkan PIN Keluarga terlebih dahulu." },
      { status: 401, headers: NO_STORE }
    );
  }

  const { expenseId } = await context.params;
  if (!ExpenseIdSchema.safeParse(expenseId).success) {
    return NextResponse.json(
      { error: "ID pengeluaran tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { data: row, error } = await supabase
      .from("infaq_expenses")
      .select("receipt_path, is_receipt_public")
      .eq("id", expenseId)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Gagal membuka bukti pengeluaran." },
        { status: 500, headers: NO_STORE }
      );
    }

    if (!row || !row.is_receipt_public || !row.receipt_path) {
      return NextResponse.json(
        { error: "Bukti pengeluaran tidak tersedia untuk ditampilkan." },
        { status: 404, headers: NO_STORE }
      );
    }

    const parsedPath = ExpenseReceiptPathSchema.safeParse(String(row.receipt_path));
    if (!parsedPath.success || !parsedPath.data) {
      return NextResponse.json(
        { error: "Bukti pengeluaran tidak valid." },
        { status: 404, headers: NO_STORE }
      );
    }

    const url = await createReceiptSignedUrl(parsedPath.data, 300);
    const isPdf = parsedPath.data.toLowerCase().endsWith(".pdf");
    return NextResponse.json({ url, isPdf }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Gagal membuka bukti pengeluaran." },
      { status: 500, headers: NO_STORE }
    );
  }
}
