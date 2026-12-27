-- =============================================================================
-- Yayasan Ibad el Rahman: Persistent Auth Rate Limiting (Serverless-Safe)
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query -> Run)
-- =============================================================================

create table if not exists public.auth_rate_limits (
  key_hash text primary key,
  attempts integer not null default 0 check (attempts >= 0),
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_auth_rate_limits_reset_at
  on public.auth_rate_limits(reset_at);

-- Deny-by-default RLS: hanya bisa diakses server-side Next.js via service_role
alter table public.auth_rate_limits enable row level security;

revoke all on table public.auth_rate_limits from anon, authenticated;
grant all on table public.auth_rate_limits to service_role;

-- Atomic increment + self-cleanup expired rows (tahan race condition paralel)
create or replace function public.record_auth_rate_limit_attempt(
  p_key_hash text,
  p_window_seconds integer default 900
)
returns table (attempts integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_new_reset timestamptz := v_now + make_interval(secs => greatest(1, p_window_seconds));
begin
  -- Bersihkan baris kedaluwarsa secara otomatis agar tabel tetap ringkas
  delete from public.auth_rate_limits
  where public.auth_rate_limits.reset_at <= v_now
    and public.auth_rate_limits.key_hash <> p_key_hash;

  return query
  insert into public.auth_rate_limits (key_hash, attempts, reset_at, updated_at)
  values (p_key_hash, 1, v_new_reset, v_now)
  on conflict (key_hash) do update
  set
    attempts = case
      when public.auth_rate_limits.reset_at <= v_now then 1
      else least(public.auth_rate_limits.attempts + 1, 1000)
    end,
    reset_at = case
      when public.auth_rate_limits.reset_at <= v_now then v_new_reset
      else public.auth_rate_limits.reset_at
    end,
    updated_at = v_now
  returning
    public.auth_rate_limits.attempts,
    public.auth_rate_limits.reset_at;
end;
$$;

revoke all on function public.record_auth_rate_limit_attempt(text, integer)
  from public, anon, authenticated;
grant execute on function public.record_auth_rate_limit_attempt(text, integer)
  to service_role;
