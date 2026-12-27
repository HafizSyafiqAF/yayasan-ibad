import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { getAdminIncomesData } from "@/lib/data/incomes";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { IncomesManager } from "@/components/incomes-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pemasukan Infaq",
};

export default async function AdminPemasukanPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const initialData = await getAdminIncomesData();

  return (
    <AdminShell
      active="pemasukan"
      adminEmail={admin.email}
      title="Pemasukan Infaq Bulanan"
      subtitle="Rincian per donatur bersifat internal (tidak ditampilkan di Portal Keluarga). Simpan satu kali dan saldo otomatis diperbarui."
    >
      <IncomesManager initialData={initialData} />
    </AdminShell>
  );
}
