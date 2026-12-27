-- =============================================================================
-- Yayasan Ibad el Rahman: Skema Database Keuangan Infaq
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query -> Run)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Helper Trigger: auto-update updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Enum Status Anggota Keluarga
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'member_status') then
    create type public.member_status as enum (
      'aktif',
      'aktif_kk',
      'gabung_kk',
      'anak',
      'almarhum'
    );
  end if;
end
$$;

-- -----------------------------------------------------------------------------
-- 3. Tabel Tahun Buku (fiscal_years)
-- -----------------------------------------------------------------------------
create table if not exists public.fiscal_years (
  year integer primary key check (year between 2020 and 2100),
  opening_balance bigint not null default 0,
  is_opening_locked boolean not null default false,
  is_closed boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_fiscal_years_updated_at on public.fiscal_years;
create trigger trg_fiscal_years_updated_at
  before update on public.fiscal_years
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Tabel Cabang Keluarga (family_branches)
-- -----------------------------------------------------------------------------
create table if not exists public.family_branches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. Tabel Anggota Keluarga (members) - RAHASIA / KHUSUS ADMIN
-- -----------------------------------------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  member_number integer not null unique check (member_number > 0),
  branch_id uuid not null references public.family_branches(id) on delete restrict,
  generation text not null check (generation in ('0', 'I', 'II', 'III', 'IV')),
  full_name text not null,
  status public.member_status not null default 'aktif',
  birth_date date,
  death_date date,
  paired_with_member_id uuid references public.members(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_members_branch on public.members(branch_id);
create index if not exists idx_members_status on public.members(status);

drop trigger if exists trg_members_updated_at on public.members;
create trigger trg_members_updated_at
  before update on public.members
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Tabel Kategori Pengeluaran (expense_categories)
-- -----------------------------------------------------------------------------
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. Tabel Pemasukan Infaq per Anggota (infaq_incomes) - RAHASIA / KHUSUS ADMIN
-- -----------------------------------------------------------------------------
create table if not exists public.infaq_incomes (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete restrict,
  year integer not null references public.fiscal_years(year) on delete restrict,
  month smallint not null check (month between 1 and 12),
  amount bigint not null check (amount >= 0),
  paid_at date,
  note text not null default '',
  receipt_path text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_infaq_incomes_member_period unique (member_id, year, month)
);

create index if not exists idx_infaq_incomes_period on public.infaq_incomes(year, month);

drop trigger if exists trg_infaq_incomes_updated_at on public.infaq_incomes;
create trigger trg_infaq_incomes_updated_at
  before update on public.infaq_incomes
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Tabel Rekap Historis Pemasukan Bulanan (monthly_income_overrides)
--    Menjaga akurasi saldo bulan historis sebelum rincian per donatur dilengkapi
-- -----------------------------------------------------------------------------
create table if not exists public.monthly_income_overrides (
  id uuid primary key default gen_random_uuid(),
  year integer not null references public.fiscal_years(year) on delete restrict,
  month smallint not null check (month between 1 and 12),
  historical_amount bigint not null check (historical_amount >= 0),
  use_override boolean not null default true,
  note text not null default '',
  updated_at timestamptz not null default now(),
  constraint uq_monthly_income_override_period unique (year, month)
);

drop trigger if exists trg_monthly_overrides_updated_at on public.monthly_income_overrides;
create trigger trg_monthly_overrides_updated_at
  before update on public.monthly_income_overrides
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. Tabel Pengeluaran Infaq Kumulatif (infaq_expenses)
-- -----------------------------------------------------------------------------
create table if not exists public.infaq_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  year integer generated always as (extract(year from expense_date)::integer) stored,
  month smallint generated always as (extract(month from expense_date)::smallint) stored,
  category_id uuid not null references public.expense_categories(id) on delete restrict,
  amount bigint not null check (amount > 0),
  recipient text not null default '',
  description text not null default '',
  receipt_path text,
  is_receipt_public boolean not null default true,
  is_historical_recap boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_infaq_expenses_period on public.infaq_expenses(year, month);
create index if not exists idx_infaq_expenses_date on public.infaq_expenses(expense_date desc);

drop trigger if exists trg_infaq_expenses_updated_at on public.infaq_expenses;
create trigger trg_infaq_expenses_updated_at
  before update on public.infaq_expenses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. Tabel Pengaturan Yayasan (app_settings) - KHUSUS SERVER / ADMIN
-- -----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. Tabel Audit Log Perubahan (audit_logs) - KHUSUS ADMIN
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null check (action in ('create', 'update', 'delete', 'settings', 'migration')),
  entity_type text not null,
  entity_id text not null default '',
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

-- -----------------------------------------------------------------------------
-- 12. Row Level Security (RLS) - Deny-by-default untuk anon & authenticated
--     Seluruh akses data melewati Next.js server layer (service_role) setelah
--     verifikasi sesi Admin atau PIN Keluarga. Ini mencegah kebocoran data
--     pribadi anggota lewat Supabase REST API publik (anon key).
-- -----------------------------------------------------------------------------
alter table public.fiscal_years enable row level security;
alter table public.family_branches enable row level security;
alter table public.members enable row level security;
alter table public.expense_categories enable row level security;
alter table public.infaq_incomes enable row level security;
alter table public.monthly_income_overrides enable row level security;
alter table public.infaq_expenses enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Revoke direct anonymous/authenticated table access as defense-in-depth
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

-- Explicitly grant full access to server-side service_role only
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- -----------------------------------------------------------------------------
-- 13. Private Storage Bucket untuk Bukti Transfer & Kwitansi
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 14. Seed Default Non-Pribadi (Kategori Pengeluaran & Pengaturan Dasar)
-- -----------------------------------------------------------------------------
insert into public.expense_categories (name, sort_order) values
  ('Dana Sehat', 1),
  ('Dana Sosial', 2),
  ('Dana Pendidikan', 3),
  ('Dana Hari Raya', 4),
  ('Dana Sosial & Hari Raya', 5),
  ('Operasional Yayasan', 6),
  ('Lainnya', 7)
on conflict (name) do nothing;

insert into public.app_settings (key, value) values
  ('foundation_name', 'Yayasan Ibad el Rahman'),
  ('chairperson_name', 'Hj. Lisda Novita Zahara Lu''lu'),
  ('treasurer_name', 'Hj. Dani Rosdiani'),
  ('family_pin_version', '1')
on conflict (key) do nothing;
