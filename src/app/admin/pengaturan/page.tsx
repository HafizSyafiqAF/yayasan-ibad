import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { getAdminSettingsData } from "@/lib/data/settings";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { SettingsManager } from "@/components/settings-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengaturan Yayasan",
};

export default async function AdminSettingsPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const data = await getAdminSettingsData();

  return (
    <AdminShell
      active="pengaturan"
      adminEmail={admin.email}
      title="Pengaturan Yayasan"
      subtitle="Kelola identitas penanda tangan laporan, PIN Keluarga, tahun buku, dan kategori pengeluaran."
    >
      <SettingsManager initialData={data} />
    </AdminShell>
  );
}
