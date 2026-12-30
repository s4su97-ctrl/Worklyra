-- Worklyra onboarding basic details (run once in Supabase SQL Editor)
alter table public.profiles
  add column if not exists phone text,
  add column if not exists job_role text,
  add column if not exists trade text,
  add column if not exists company_name text,
  add column if not exists site_name text,
  add column if not exists company_invite_code text,
  add column if not exists experience_years text,
  add column if not exists work_knowledge text,
  add column if not exists skills text[] not null default '{}',
  add column if not exists tools_known text[] not null default '{}',
  add column if not exists safety_knowledge text,
  add column if not exists preferred_work text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz;

alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles add constraint profiles_job_role_check
  check (job_role is null or job_role in ('Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour'));

alter table public.profiles drop constraint if exists profiles_trade_check;
alter table public.profiles add constraint profiles_trade_check
  check (trade is null or trade in ('Civil','Electrical','Plumbing','Fire','HVAC','ELV','MEP','Finishing','Interior','Mechanical','Survey','Safety','QA/QC','Planning','Store','Administration','General','HVAC / MEP'));

-- Membership keeps permission role (admin/supervisor/worker/viewer) + employee ID per company.
alter table public.memberships
  add column if not exists job_role text,
  add column if not exists trade text,
  add column if not exists phone text;
alter table public.memberships drop constraint if exists memberships_job_role_check;
alter table public.memberships add constraint memberships_job_role_check
  check (job_role is null or job_role in ('Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour','Viewer'));

-- RLS: user can read/update only own profile (onboarding save once).
alter table public.profiles enable row level security;
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- Supervisor+ can view member assessment profiles in same company; labour own only (profiles_own above).
drop policy if exists profiles_company_read on public.profiles;
create policy profiles_company_read on public.profiles for select
  using (id = auth.uid() or exists (
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.company_id = mine.company_id
    where mine.user_id = auth.uid() and mine.status='approved'
      and mine.role in ('admin','supervisor')
      and theirs.user_id = profiles.id and theirs.status='approved'));

alter table public.profiles add column if not exists designation text;
