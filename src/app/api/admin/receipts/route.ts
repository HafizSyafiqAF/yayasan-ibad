import { NextResponse, type NextRequest } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/guards";
import { isTrustedOrigin } from "@/lib/auth/csrf";
import { ReceiptPathSchema } from "@/lib/domain/finance";
import {
  createReceiptSignedUrl,
  detectAllowedReceiptType,
  MAX_RECEIPT_BYTES,
  uploadPrivateReceipt,
} from "@/lib/storage/receipts";

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai pengurus." },
      { status: 401 }
    );
  }

  const rawPath = request.nextUrl.searchParams.get("path") ?? "";
  const parsed = ReceiptPathSchema.safeParse(rawPath);
  if (!parsed.success || !parsed.data) {
    return NextResponse.json(
      { error: "Path bukti lampiran tidak valid." },
      { status: 400 }
    );
  }

  try {
    const url = await createReceiptSignedUrl(parsed.data, 300);
    return NextResponse.json(
      { url },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal membuka file bukti lampiran." },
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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan file tidak valid." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const folderRaw = String(formData.get("folder") ?? "");
  const yearRaw = Number(formData.get("year") ?? new Date().getFullYear());

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "File bukti belum dipilih." },
      { status: 400 }
    );
  }

  if (folderRaw !== "incomes" && folderRaw !== "expenses") {
    return NextResponse.json(
      { error: "Tujuan folder lampiran tidak valid." },
      { status: 400 }
    );
  }

  if (!Number.isInteger(yearRaw) || yearRaw < 2020 || yearRaw > 2100) {
    return NextResponse.json(
      { error: "Tahun lampiran tidak valid." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_RECEIPT_BYTES) {
    return NextResponse.json(
      { error: "Ukuran file bukti maksimal 2 MB." },
      { status: 400 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectAllowedReceiptType(bytes);
  if (!detected) {
    return NextResponse.json(
      {
        error:
          "Format file tidak didukung. Gunakan foto JPG, PNG, WebP, atau dokumen PDF.",
      },
      { status: 400 }
    );
  }

  try {
    const path = await uploadPrivateReceipt({
      folder: folderRaw,
      year: yearRaw,
      bytes,
      detected,
    });
    return NextResponse.json({ ok: true, path }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengunggah bukti lampiran. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
