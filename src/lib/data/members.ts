import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type {
  FamilyBranch,
  MemberGeneration,
  MemberRecord,
  MemberStatus,
} from "@/lib/domain/member";

export async function listMembersWithBranches(): Promise<{
  branches: FamilyBranch[];
  members: MemberRecord[];
  nextMemberNumber: number;
}> {
  const supabase = createSupabaseAdminClient();

  const [branchesRes, membersRes] = await Promise.all([
    supabase
      .from("family_branches")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("members")
      .select(
        "id, member_number, branch_id, generation, full_name, status, birth_date, death_date, paired_with_member_id, sort_order"
      )
      .order("sort_order", { ascending: true })
      .order("member_number", { ascending: true }),
  ]);

  if (branchesRes.error) {
    throw new Error("Gagal memuat daftar cabang keluarga.");
  }
  if (membersRes.error) {
    throw new Error("Gagal memuat daftar anggota keluarga.");
  }

  // Paginate member_id lookup so PostgREST 1,000-row cap never hides transaction history
  const txMemberIds = new Set<string>();
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data: chunk, error: txErr } = await supabase
      .from("infaq_incomes")
      .select("member_id")
      .range(from, from + pageSize - 1);
    if (txErr) {
      throw new Error("Gagal memeriksa riwayat transaksi anggota.");
    }
    for (const row of chunk ?? []) {
      txMemberIds.add(String(row.member_id));
    }
    if (!chunk || chunk.length < pageSize) break;
  }

  const branches = (branchesRes.data ?? []) as FamilyBranch[];
  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));

  const rawMembers = membersRes.data ?? [];
  const nameById = new Map(
    rawMembers.map((m) => [String(m.id), String(m.full_name)])
  );

  let maxNo = 0;
  const members: MemberRecord[] = rawMembers.map((row) => {
    const num = Number(row.member_number);
    if (num > maxNo) maxNo = num;
    const pairedId = row.paired_with_member_id
      ? String(row.paired_with_member_id)
      : null;

    return {
      id: String(row.id),
      member_number: num,
      branch_id: String(row.branch_id),
      branch_name: branchNameById.get(String(row.branch_id)) ?? "-",
      generation: String(row.generation) as MemberGeneration,
      full_name: String(row.full_name),
      status: String(row.status) as MemberStatus,
      birth_date: row.birth_date ? String(row.birth_date) : null,
      death_date: row.death_date ? String(row.death_date) : null,
      paired_with_member_id: pairedId,
      paired_with_name: pairedId ? (nameById.get(pairedId) ?? null) : null,
      sort_order: Number(row.sort_order),
      has_transactions: txMemberIds.has(String(row.id)),
    };
  });

  return {
    branches,
    members,
    nextMemberNumber: maxNo + 1,
  };
}
