import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "settings"
  | "migration";

export async function writeAuditLog(params: {
  actorEmail: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  summary: string;
}): Promise<void> {
  try {
    const supabase = createSupabaseAdminClient();
    await supabase.from("audit_logs").insert({
      actor_email: params.actorEmail,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? "",
      summary: params.summary,
    });
  } catch {
    // Audit log failure must not crash primary financial write
  }
}
