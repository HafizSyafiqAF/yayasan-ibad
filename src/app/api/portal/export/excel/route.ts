import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import {
  getPortalBalanceData,
  getPortalExpensesData,
  PortalYearNotFoundError,
} from "@/lib/data/portal";
import { buildPortalExcelBuffer } from "@/lib/export/workbooks";

const NO_STORE = { "Cache-Control": "no-store, private" };

/**
 * Exports the 2-sheet family-safe Excel report (Balance Infaq + Out Infaq).
 * Restricted strictly to Admin (Bendahara / Ketua); family PIN users are view-only.
 */
export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses unduh laporan khusus pengurus yayasan." },
      { status: 401, headers: NO_STORE }
    );
  }

  const yearParam = request.nextUrl.searchParams.get("year");
  const parsedYear = yearParam ? Number(yearParam) : undefined;
  if (
    yearParam &&
    (!Number.isInteger(parsedYear) || parsedYear! < 2020 || parsedYear! > 2100)
  ) {
    return NextResponse.json(
      { error: "Parameter tahun tidak valid." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const strictYear = Boolean(yearParam);
    const [balance, expensesData] = await Promise.all([
      getPortalBalanceData(parsedYear, { strictYear }),
      getPortalExpensesData(parsedYear, { strictYear }),
    ]);

    const buffer = buildPortalExcelBuffer({
      balance,
      expenses: expensesData.expenses,
    });

    const filename = `Laporan_Infaq_Yayasan_Ibad_el_Rahman_${balance.year}.xlsx`;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof PortalYearNotFoundError) {
      return NextResponse.json(
        { error: err.message },
        { status: 404, headers: NO_STORE }
      );
    }
    return NextResponse.json(
      { error: "Gagal membuat file Excel laporan." },
      { status: 500, headers: NO_STORE }
    );
  }
}
