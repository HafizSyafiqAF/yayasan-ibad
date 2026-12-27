import { isSupabaseConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/guards";
import { listMembersWithBranches } from "@/lib/data/members";
import { SetupNotice } from "@/components/setup-notice";
import { AdminShell } from "@/components/admin-shell";
import { MembersManager } from "@/components/members-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Anggota Keluarga",
};

export default async function AdminAnggotaPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  const admin = await requireAdmin();
  const { branches, members, nextMemberNumber } =
    await listMembersWithBranches();

  return (
    <AdminShell
      active="anggota"
      adminEmail={admin.email}
      title="Data Anggota Keluarga"
      subtitle="Daftar internal seluruh anggota lintas generasi. Informasi ini hanya dapat dilihat oleh pengurus."
    >
      <MembersManager
        initialBranches={branches}
        initialMembers={members}
        initialNextNumber={nextMemberNumber}
      />
    </AdminShell>
  );
}
