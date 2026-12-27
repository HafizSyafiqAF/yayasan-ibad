import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { getAdminExpensesData } from "@/lib/data/expenses";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { ExpensesManager } from "@/components/expenses-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengeluaran Infaq",
};

export default async function AdminPengeluaranPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const initialData = await getAdminExpensesData();

  return (
    <AdminShell
      active="pengeluaran"
      adminEmail={admin.email}
      title="Buku Kas Pengeluaran"
      subtitle="Pencatatan pengeluaran kumulatif sepanjang tahun beserta bukti transfer atau kwitansi."
    >
      <ExpensesManager initialData={initialData} />
    </AdminShell>
  );
}
