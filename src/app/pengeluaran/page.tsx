import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { getPortalAccess } from "@/lib/auth/guards";
import { getPortalExpensesData } from "@/lib/data/portal";
import { SetupNotice } from "@/components/setup-notice";
import { PortalShell } from "@/components/portal-shell";
import { PortalExpensesView } from "@/components/portal-expenses-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Daftar Pengeluaran",
};

export default async function PortalPengeluaranPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const access = await getPortalAccess();
  if (!access.isAuthorized || !access.role) {
    redirect("/masuk");
  }

  const sp = await searchParams;
  const requestedYear =
    sp.year && /^\d{4}$/.test(sp.year) ? Number(sp.year) : undefined;

  const data = await getPortalExpensesData(requestedYear);

  return (
    <PortalShell
      active="pengeluaran"
      role={access.role}
      foundationName={data.foundationName}
      title="Daftar Pengeluaran Infaq"
      subtitle="Rincian penyaluran dana sosial, kesehatan, pendidikan, dan hari raya."
    >
      <PortalExpensesView
        key={data.year}
        initialData={data}
        canExport={access.role === "admin"}
      />
    </PortalShell>
  );
}
