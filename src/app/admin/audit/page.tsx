import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { getAdminAuditLogs } from "@/lib/data/settings";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { AuditLogView } from "@/components/audit-log-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Log Audit Pengurus",
};

export default async function AdminAuditPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const logs = await getAdminAuditLogs(200);

  return (
    <AdminShell
      active="audit"
      adminEmail={admin.email}
      title="Log Audit Pengurus"
      subtitle="Riwayat kronologis penambahan, perubahan, penghapusan transaksi, dan perubahan pengaturan."
    >
      <AuditLogView logs={logs} />
    </AdminShell>
  );
}
