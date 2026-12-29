-- Worklyra onboarding basic details (run once in Supabase SQL Editor)
alter table public.profiles
  add column if not exists phone text,
  add column if not exists job_role text,
  add column if not exists trade text,
  add column if not exists company_name text,
  add column if not exists site_name text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz;

alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles add constraint profiles_job_role_check
  check (job_role is null or job_role in ('PM','Engineer','Site Engineer','Supervisor','Labour'));

alter table public.profiles drop constraint if exists profiles_trade_check;
alter table public.profiles add constraint profiles_trade_check
  check (trade is null or trade in ('Civil','Mechanical','Electrical','Plumbing','HVAC / MEP','Finishing','Safety','General'));

-- Membership keeps permission role (admin/supervisor/worker/viewer) + employee ID per company.
alter table public.memberships
  add column if not exists job_role text,
  add column if not exists trade text,
  add column if not exists phone text;

-- RLS: user can read/update only own profile (onboarding save once).
alter table public.profiles enable row level security;
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update on public.profiles to authenticated;
revoke all on public.profiles from anon;
