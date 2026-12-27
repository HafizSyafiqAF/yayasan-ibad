"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  MagnifyingGlass,
  Plus,
  PencilSimple,
  Trash,
  X,
  WarningCircle,
  CheckCircle,
  LockSimple,
} from "@phosphor-icons/react";
import {
  calculateMemberAge,
  formatShortDateId,
  MEMBER_GENERATIONS,
  MEMBER_STATUS_LABEL,
  MEMBER_STATUSES,
  type FamilyBranch,
  type MemberGeneration,
  type MemberRecord,
  type MemberStatus,
} from "@/lib/domain/member";

interface MembersManagerProps {
  initialBranches: FamilyBranch[];
  initialMembers: MemberRecord[];
  initialNextNumber: number;
}

interface MemberFormState {
  member_number: string;
  branch_id: string;
  generation: MemberGeneration;
  full_name: string;
  status: MemberStatus;
  birth_date: string;
  death_date: string;
  paired_with_member_id: string;
}

const STATUS_BADGE_CLASS: Record<MemberStatus, string> = {
  aktif: "bg-brand-soft text-brand",
  aktif_kk: "bg-brand-soft text-brand",
  gabung_kk: "bg-subtle text-ink-secondary",
  anak: "bg-expense-soft text-expense",
  almarhum: "bg-subtle text-ink-muted",
};

const GEN_INDENT_CLASS: Record<MemberGeneration, string> = {
  "0": "pl-0",
  I: "pl-3",
  II: "pl-6",
  III: "pl-9",
  IV: "pl-12",
};

export function MembersManager({
  initialBranches,
  initialMembers,
  initialNextNumber,
}: MembersManagerProps) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberRecord[]>(initialMembers);
  const [branches] = useState<FamilyBranch[]>(initialBranches);
  const [nextNumber, setNextNumber] = useState<number>(initialNextNumber);

  // Filters
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modal & feedback state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [form, setForm] = useState<MemberFormState>(() => ({
    member_number: String(initialNextNumber),
    branch_id: initialBranches[0]?.id ?? "",
    generation: "II",
    full_name: "",
    status: "aktif",
    birth_date: "",
    death_date: "",
    paired_with_member_id: "",
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<MemberRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Toast notice
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalOpen(false);
        setDeleteTarget(null);
      }
    }
    if (modalOpen || deleteTarget) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [modalOpen, deleteTarget]);

  // Summary counts
  const counts = useMemo(() => {
    let aktifPayer = 0;
    let gabung = 0;
    let anak = 0;
    let almarhum = 0;
    for (const m of members) {
      if (m.status === "aktif" || m.status === "aktif_kk") aktifPayer++;
      else if (m.status === "gabung_kk") gabung++;
      else if (m.status === "anak") anak++;
      else if (m.status === "almarhum") almarhum++;
    }
    return {
      total: members.length,
      aktifPayer,
      gabung,
      anak,
      almarhum,
    };
  }, [members]);

  // Filtered rows
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (branchFilter !== "all" && m.branch_id !== branchFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (q && !m.full_name.toLowerCase().includes(q) && !m.branch_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [members, search, branchFilter, statusFilter]);

  // Candidate KK partners for Gabung KK dropdown
  const partnerCandidates = useMemo(
    () =>
      members.filter(
        (m) =>
          (m.status === "aktif_kk" || m.status === "aktif") &&
          m.id !== editingMember?.id
      ),
    [members, editingMember]
  );

  async function reloadData() {
    const res = await fetch("/api/admin/members", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        members: MemberRecord[];
        nextMemberNumber: number;
      };
      setMembers(data.members);
      setNextNumber(data.nextMemberNumber);
    }
    router.refresh();
  }

  function openCreateModal() {
    setEditingMember(null);
    setFormError(null);
    setForm({
      member_number: String(nextNumber),
      branch_id: branches[0]?.id ?? "",
      generation: "II",
      full_name: "",
      status: "aktif",
      birth_date: "",
      death_date: "",
      paired_with_member_id: "",
    });
    setModalOpen(true);
  }

  function openEditModal(member: MemberRecord) {
    setEditingMember(member);
    setFormError(null);
    setForm({
      member_number: String(member.member_number),
      branch_id: member.branch_id,
      generation: member.generation,
      full_name: member.full_name,
      status: member.status,
      birth_date: member.birth_date ?? "",
      death_date: member.death_date ?? "",
      paired_with_member_id: member.paired_with_member_id ?? "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      const payload = {
        member_number: form.member_number ? Number(form.member_number) : undefined,
        branch_id: form.branch_id,
        generation: form.generation,
        full_name: form.full_name.trim(),
        status: form.status,
        birth_date: form.birth_date || null,
        death_date: form.status === "almarhum" ? form.death_date || null : null,
        paired_with_member_id:
          form.status === "gabung_kk" ? form.paired_with_member_id || null : null,
      };

      const url = editingMember
        ? `/api/admin/members/${editingMember.id}`
        : "/api/admin/members";
      const method = editingMember ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(data.error ?? "Gagal menyimpan data anggota.");
        return;
      }

      setModalOpen(false);
      setNotice(
        editingMember
          ? `Data ${payload.full_name} berhasil diperbarui.`
          : `Anggota baru ${payload.full_name} berhasil ditambahkan.`
      );
      await reloadData();
    } catch {
      setFormError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleting(true);

    try {
      const res = await fetch(`/api/admin/members/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? "Gagal menghapus anggota.");
        return;
      }

      const deletedName = deleteTarget.full_name;
      setDeleteTarget(null);
      setNotice(`Anggota ${deletedName} telah dihapus.`);
      await reloadData();
    } catch {
      setDeleteError("Gagal terhubung ke server.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Minimalist Summary Strip */}
      <section
        aria-label="Ringkasan Anggota"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-5"
      >
        {[
          { label: "Total Anggota", value: counts.total, accent: false },
          { label: "Penyetor Aktif / KK", value: counts.aktifPayer, accent: true },
          { label: "Gabung KK", value: counts.gabung, accent: false },
          { label: "Anak", value: counts.anak, accent: false },
          { label: "Almarhum", value: counts.almarhum, accent: false },
        ].map((stat) => (
          <div key={stat.label} className="bg-surface px-4 py-3.5">
            <p className="text-xs font-medium text-ink-muted">{stat.label}</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                stat.accent ? "text-brand" : "text-ink"
              }`}
            >
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-md border border-[#cde0cc] bg-brand-soft px-4 py-3 text-sm text-brand"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle size={18} weight="regular" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="rounded p-1 text-brand hover:bg-black/5"
          >
            <X size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Filter & Action Toolbar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <MagnifyingGlass
              size={17}
              weight="regular"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau cabang..."
              aria-label="Cari nama anggota atau cabang keluarga"
              className="min-h-11 w-full rounded-md border border-hairline bg-surface py-2 pr-3 pl-9 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter cabang keluarga"
            className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          >
            <option value="all">Semua Cabang ({branches.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status anggota"
            className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
          >
            <option value="all">Semua Status</option>
            {MEMBER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {MEMBER_STATUS_LABEL[st]}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-hover active:scale-[0.99]"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span>Tambah Anggota</span>
        </button>
      </section>

      {/* Empty State */}
      {filteredMembers.length === 0 ? (
        <section className="rounded-lg border border-hairline bg-surface p-10 text-center">
          <p className="text-sm font-medium text-ink">
            Tidak ada anggota yang sesuai dengan filter.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Ubah kata kunci pencarian atau pilih &quot;Semua Cabang / Status&quot;.
          </p>
        </section>
      ) : (
        <>
          {/* Desktop Editorial Table */}
          <div className="hidden overflow-hidden rounded-lg border border-hairline bg-surface md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-subtle/70 text-xs font-semibold tracking-wide text-ink-secondary uppercase">
                    <th className="px-3.5 py-3 text-center">No</th>
                    <th className="px-3 py-3 text-center">Gen</th>
                    <th className="px-3.5 py-3">Cabang</th>
                    <th className="px-3.5 py-3">Nama Anggota</th>
                    <th className="px-3.5 py-3">Status</th>
                    <th className="px-3.5 py-3">Tgl Lahir</th>
                    <th className="px-3 py-3 text-center">Umur</th>
                    <th className="px-3.5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m, idx) => {
                    const prev = filteredMembers[idx - 1];
                    const isNewBranch = prev && prev.branch_id !== m.branch_id;
                    const isMuted =
                      m.status === "gabung_kk" || m.status === "almarhum";
                    const age = calculateMemberAge(m.birth_date, m.status);

                    return (
                      <tr
                        key={m.id}
                        className={`border-b border-hairline/70 last:border-b-0 ${
                          isNewBranch ? "border-t-2 border-t-[#d4d3cd]" : ""
                        } ${isMuted ? "bg-canvas/70 text-ink-muted" : "bg-surface text-ink"}`}
                      >
                        <td className="px-3.5 py-3 text-center font-mono text-xs tabular-nums text-ink-muted">
                          {m.member_number}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs text-ink-muted">
                          {m.generation}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-ink-secondary">
                          {m.branch_name}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className={GEN_INDENT_CLASS[m.generation]}>
                            <span
                              className={
                                isMuted
                                  ? "italic text-ink-muted"
                                  : m.generation === "0" || m.generation === "I"
                                  ? "font-semibold text-ink"
                                  : "font-medium text-ink"
                              }
                            >
                              {m.full_name}
                            </span>
                            {m.paired_with_name && (
                              <p className="mt-0.5 text-xs text-ink-muted">
                                Gabung KK: {m.paired_with_name}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[m.status]}`}
                          >
                            {MEMBER_STATUS_LABEL[m.status]}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-xs tabular-nums text-ink-secondary">
                          {formatShortDateId(m.birth_date)}
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs tabular-nums text-ink-secondary">
                          {age}
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              aria-label={`Ubah ${m.full_name}`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-hairline bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                            >
                              <PencilSimple size={14} weight="regular" aria-hidden="true" />
                              <span>Ubah</span>
                            </button>
                            {m.has_transactions ? (
                              <span
                                title="Memiliki riwayat transaksi infaq (tidak dapat dihapus)"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-ink-muted/60"
                              >
                                <LockSimple size={15} weight="regular" aria-hidden="true" />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(m);
                                }}
                                aria-label={`Hapus ${m.full_name}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-danger transition-colors hover:bg-danger-soft"
                              >
                                <Trash size={15} weight="regular" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List (< 768px) */}
          <div className="space-y-3 md:hidden">
            {filteredMembers.map((m) => {
              const isMuted =
                m.status === "gabung_kk" || m.status === "almarhum";
              const age = calculateMemberAge(m.birth_date, m.status);

              return (
                <article
                  key={m.id}
                  className={`rounded-lg border border-hairline p-4 ${
                    isMuted ? "bg-canvas/70" : "bg-surface"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-ink-muted">
                        #{m.member_number} · Gen {m.generation} · {m.branch_name}
                      </p>
                      <h2
                        className={`mt-1 text-base ${
                          isMuted
                            ? "italic text-ink-muted"
                            : "font-semibold text-ink"
                        }`}
                      >
                        {m.full_name}
                      </h2>
                      {m.paired_with_name && (
                        <p className="mt-0.5 text-xs text-ink-muted">
                          Gabung KK: {m.paired_with_name}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[m.status]}`}
                    >
                      {MEMBER_STATUS_LABEL[m.status]}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3">
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Lahir: {formatShortDateId(m.birth_date)} · Umur:{" "}
                      <strong className="font-mono font-medium text-ink">
                        {age}
                      </strong>
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3.5 text-xs font-medium text-ink"
                      >
                        <PencilSimple size={14} weight="regular" aria-hidden="true" />
                        <span>Ubah</span>
                      </button>
                      {!m.has_transactions && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(m);
                          }}
                          aria-label={`Hapus ${m.full_name}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-hairline bg-surface text-danger"
                        >
                          <Trash size={15} weight="regular" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-modal-title"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg border border-hairline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <h2
                id="member-modal-title"
                className="font-serif text-xl font-medium text-ink"
              >
                {editingMember ? "Ubah Data Anggota" : "Tambah Anggota Keluarga"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="m-number"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    No. Urut
                  </label>
                  <input
                    id="m-number"
                    type="number"
                    min={1}
                    max={9999}
                    required
                    value={form.member_number}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        member_number: e.target.value,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 font-mono text-sm tabular-nums text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="m-gen"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Generasi
                  </label>
                  <select
                    id="m-gen"
                    value={form.generation}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        generation: e.target.value as MemberGeneration,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  >
                    {MEMBER_GENERATIONS.map((g) => (
                      <option key={g} value={g}>
                        Gen {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="m-status"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Status
                  </label>
                  <select
                    id="m-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as MemberStatus,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  >
                    {MEMBER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {MEMBER_STATUS_LABEL[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="m-branch"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  Cabang Keluarga
                </label>
                <select
                  id="m-branch"
                  required
                  value={form.branch_id}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, branch_id: e.target.value }))
                  }
                  className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="m-name"
                  className="mb-1 block text-xs font-medium text-ink-secondary"
                >
                  Nama Lengkap
                </label>
                <input
                  id="m-name"
                  type="text"
                  required
                  maxLength={120}
                  value={form.full_name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  placeholder="Contoh: Muhammad Fulan"
                  className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="m-dob"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Tanggal Lahir (opsional)
                  </label>
                  <input
                    id="m-dob"
                    type="date"
                    value={form.birth_date}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, birth_date: e.target.value }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  />
                </div>

                {form.status === "almarhum" && (
                  <div>
                    <label
                      htmlFor="m-death"
                      className="mb-1 block text-xs font-medium text-ink-secondary"
                    >
                      Tanggal Wafat (opsional)
                    </label>
                    <input
                      id="m-death"
                      type="date"
                      value={form.death_date}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          death_date: e.target.value,
                        }))
                      }
                      className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {form.status === "gabung_kk" && (
                <div>
                  <label
                    htmlFor="m-partner"
                    className="mb-1 block text-xs font-medium text-ink-secondary"
                  >
                    Gabung Infaq dengan KK
                  </label>
                  <select
                    id="m-partner"
                    value={form.paired_with_member_id}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        paired_with_member_id: e.target.value,
                      }))
                    }
                    className="min-h-11 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                  >
                    <option value="">-- Pilih pasangan / KK --</option>
                    {partnerCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.member_number} {p.full_name} ({p.branch_name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#f2c6c6] bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
                >
                  <WarningCircle
                    size={18}
                    weight="regular"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-11 items-center rounded-md bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Data"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border border-hairline bg-surface p-6">
            <h2
              id="delete-modal-title"
              className="font-serif text-xl font-medium text-ink"
            >
              Hapus Anggota?
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Anda akan menghapus{" "}
              <strong className="font-semibold text-ink">
                {deleteTarget.full_name}
              </strong>{" "}
              dari daftar anggota. Tindakan ini hanya diperbolehkan untuk
              anggota yang belum memiliki riwayat transaksi infaq.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-md border border-[#f2c6c6] bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
              >
                <WarningCircle
                  size={18}
                  weight="regular"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-11 items-center rounded-md border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex min-h-11 items-center rounded-md bg-danger px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
