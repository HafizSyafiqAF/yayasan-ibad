import "server-only";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  detectAllowedReceiptType,
  type DetectedFileType,
} from "./receipt-magic";

export { detectAllowedReceiptType, type DetectedFileType };

export const RECEIPT_BUCKET = "receipts";
export const MAX_RECEIPT_BYTES = 2 * 1024 * 1024; // 2 MB

export async function uploadPrivateReceipt(params: {
  folder: "incomes" | "expenses";
  year: number;
  bytes: Uint8Array;
  detected: DetectedFileType;
}): Promise<string> {
  const supabase = createSupabaseAdminClient();
  const storagePath = `${params.folder}/${params.year}/${crypto.randomUUID()}.${params.detected.ext}`;

  const { error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(storagePath, params.bytes, {
      contentType: params.detected.mime,
      upsert: false,
    });

  if (error) {
    console.error("[storage upload]", error.message);
    throw new Error("Gagal mengunggah file bukti ke penyimpanan.");
  }

  return storagePath;
}

export async function createReceiptSignedUrl(
  storagePath: string,
  expiresInSeconds = 300
): Promise<string> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    console.error("[storage signedUrl]", error?.message);
    throw new Error("Gagal membuka tautan bukti lampiran.");
  }

  return data.signedUrl;
}

export async function removePrivateReceipt(storagePath: string): Promise<void> {
  try {
    const supabase = createSupabaseAdminClient();
    await supabase.storage.from(RECEIPT_BUCKET).remove([storagePath]);
  } catch {
    // Non-fatal cleanup
  }
}
