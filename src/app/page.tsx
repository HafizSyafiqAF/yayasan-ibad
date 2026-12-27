import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { getPortalAccess } from "@/lib/auth/guards";
import { getPortalBalanceData } from "@/lib/data/portal";
import { SetupNotice } from "@/components/setup-notice";
import { PortalShell } from "@/components/portal-shell";
import { PortalBalanceView } from "@/components/portal-balance-view";

export const dynamic = "force-dynamic";

export default async function HomePage({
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

  const data = await getPortalBalanceData(requestedYear);

  return (
    <PortalShell
      active="laporan"
      role={access.role}
      foundationName={data.foundationName}
      title="Laporan Keuangan Infaq"
      subtitle="Ringkasan saldo, arus kas bulanan, dan perkembangan kas yayasan."
    >
      <PortalBalanceView
        key={data.year}
        initialData={data}
        canExport={access.role === "admin"}
      />
    </PortalShell>
  );
}
