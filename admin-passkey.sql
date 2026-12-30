-- Worklyra role passkeys. Run once in Supabase SQL Editor (Worklyra project).
-- Separate passkey per designation: Company Admin / PM / Engineer /
-- Site Engineer / Supervisor / Labour. Only salted PBKDF2 hashes are stored;
-- verification is server-side in the admin-passkey Edge Function.

create table if not exists public.company_passkeys (
  company_id uuid not null references public.companies(id) on delete cascade,
  role text not null default 'Company Admin',
  passkey_hash text not null,
  passkey_salt text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (company_id, role)
);

-- Upgrade an earlier Admin-only table, if it already exists.
alter table public.company_passkeys
  add column if not exists role text not null default 'Company Admin';
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.company_passkeys'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (company_id)'
  ) then
    alter table public.company_passkeys drop constraint company_passkeys_pkey;
    alter table public.company_passkeys
      add constraint company_passkeys_pkey primary key (company_id, role);
  end if;
end $$;

alter table public.company_passkeys enable row level security;
revoke all on public.company_passkeys from anon, authenticated, public;
grant all on public.company_passkeys to service_role;
