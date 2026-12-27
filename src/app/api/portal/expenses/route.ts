import { NextResponse, type NextRequest } from "next/server";
import { getPortalAccess } from "@/lib/auth/guards";
import {
  getPortalExpensesData,
  PortalYearNotFoundError,
} from "@/lib/data/portal";

const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET(request: NextRequest) {
  const access = await getPortalAccess();
  if (!access.isAuthorized) {
    return NextResponse.json(
      { error: "Silakan masukkan PIN Keluarga terlebih dahulu." },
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
    const payload = await getPortalExpensesData(parsedYear, {
      strictYear: Boolean(yearParam),
    });
    return NextResponse.json(payload, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof PortalYearNotFoundError) {
      return NextResponse.json(
        { error: err.message },
        { status: 404, headers: NO_STORE }
      );
    }
    return NextResponse.json(
      { error: "Gagal memuat daftar pengeluaran." },
      { status: 500, headers: NO_STORE }
    );
  }
}
