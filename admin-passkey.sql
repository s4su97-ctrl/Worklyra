-- Worklyra Admin passkey storage.
-- Run once in Supabase SQL Editor (Worklyra project only).
-- Passkeys are never stored in plain text: the admin-passkey Edge Function
-- stores a salted PBKDF2 hash here and verifies server-side with the
-- service role. No client role can read this table.

create table if not exists public.company_passkeys (
  company_id uuid primary key references public.companies(id) on delete cascade,
  passkey_hash text not null,
  passkey_salt text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_passkeys enable row level security;

revoke all on public.company_passkeys from anon, authenticated, public;
grant all on public.company_passkeys to service_role;
