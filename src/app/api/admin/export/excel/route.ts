import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import {
  getPortalBalanceData,
  getPortalExpensesData,
  PortalYearNotFoundError,
} from "@/lib/data/portal";
import { getAdminIncomesData } from "@/lib/data/incomes";
import { buildAdminExcelBuffer } from "@/lib/export/workbooks";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses khusus pengurus yayasan." },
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
    const balance = await getPortalBalanceData(parsedYear, { strictYear });
    const [expensesData, incomesData] = await Promise.all([
      getPortalExpensesData(balance.year, { strictYear: true }),
      getAdminIncomesData(balance.year),
    ]);

    const buffer = buildAdminExcelBuffer({
      balance,
      expenses: expensesData.expenses,
      incomes: {
        year: balance.year,
        members: incomesData.members,
        incomes: incomesData.incomes,
        overrides: incomesData.overrides,
      },
    });

    const filename = `Arsip_Lengkap_Infaq_Yayasan_Ibad_el_Rahman_${balance.year}.xlsx`;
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
      { error: "Gagal membuat file Excel arsip lengkap." },
      { status: 500, headers: NO_STORE }
    );
  }
}
