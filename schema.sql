-- Worklyra — Supabase schema (applied 2026-12-30 to Worklyra project only)
-- Email auth via Supabase Auth. Admin approval is mandatory for access.
-- Company/invite code and employee/member ID are OPTIONAL.

create extension if not exists pgcrypto;

create type member_role as enum ('admin','supervisor','worker','viewer');
create type approval_status as enum ('pending','approved','rejected');

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique,              -- optional join code
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  employee_id text,                     -- optional: company/member ID e.g. ULCCS member no.
  phone text,
  job_role text check (job_role in ('Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour')),
  trade text check (trade in ('Civil','Electrical','Plumbing','Fire','HVAC','ELV','MEP','Finishing','Interior','Mechanical','Survey','Safety','QA/QC','Planning','Store','Administration','General','HVAC / MEP')),
  company_name text,
  site_name text,
  company_invite_code text,
  experience_years text,
  work_knowledge text,
  skills text[] not null default '{}',
  tools_known text[] not null default '{}',
  safety_knowledge text,
  preferred_work text,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role member_role not null default 'worker',
  status approval_status not null default 'pending',  -- admin must approve
  employee_id text,                     -- optional, per company
  invited_by uuid references profiles(id),
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz default now(),
  unique(company_id, user_id)
);

create table sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  location text,
  active boolean default true,
  created_at timestamptz default now()
);

create table site_assignments (
  site_id uuid references sites(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key(site_id,user_id)
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  site_id uuid references sites(id),
  name text not null,
  unit text not null default 'Nos',
  balance numeric not null default 0,
  low_threshold numeric not null default 0,
  unique(company_id, site_id, name)
);

create table daily_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  site_id uuid not null references sites(id),
  worker_id uuid not null references profiles(id),
  entry_date date not null default current_date,
  block text, area text,
  work_done text not null,
  work_status text check (work_status in ('Pending','Ongoing','Completed','Blocked')),
  manpower int default 0,
  remarks text,
  photo_path text,                      -- private Storage path: company_id/entry_id/file
  approval approval_status not null default 'pending',
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  stock_deducted boolean default false,
  created_at timestamptz default now()
);

create table entry_materials (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references daily_entries(id) on delete cascade,
  material_id uuid references materials(id),
  material_name text not null,
  qty numeric not null check (qty > 0),
  unit text not null
);

create table entry_machines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references daily_entries(id) on delete cascade,
  machine_name text not null
);

create table requirements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  site_id uuid references sites(id),
  requested_by uuid not null references profiles(id),
  entry_id uuid references daily_entries(id),
  item text not null,
  qty text,
  note text,
  status approval_status not null default 'pending',
  approved_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  site_id uuid references sites(id),
  worker_id uuid not null references profiles(id),
  att_date date not null default current_date,
  area text,
  mark text not null check (mark in ('present','half','absent')),
  in_time time,
  out_time time,
  status approval_status not null default 'pending',
  corrected_by uuid references profiles(id),
  unique(company_id, worker_id, att_date)
);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  material_id uuid not null references materials(id),
  entry_id uuid references daily_entries(id),
  qty_delta numeric not null,           -- negative = used, positive = purchase/transfer in
  reason text not null,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

-- Files are TEMPORARY cloud distribution, not permanent storage.
-- Cloud object is erased after all target users download it (or expiry/manual).
create table files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  site_id uuid references sites(id),          -- null = whole company
  title text not null,
  category text not null check (category in ('Drawing','BOQ','Safety','Photo','Document')),
  file_name text not null,
  storage_path text,                          -- private bucket path; NULL after erase
  size_bytes bigint,
  uploaded_by uuid not null references profiles(id),
  status text not null default 'available' check (status in ('available','erased')),
  expires_at timestamptz not null default now() + interval '7 days',
  erased_at timestamptz,
  erase_reason text check (erase_reason in ('all-downloaded','admin-erased','expired')),
  created_at timestamptz default now()
);

-- Who the file was sent to + one-time download log (kept after erase).
create table file_targets (
  file_id uuid not null references files(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  downloaded_at timestamptz,                  -- null = still pending
  primary key(file_id, user_id)
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id),
  actor_id uuid references profiles(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb,
  created_at timestamptz default now()
);

-- Helpers (security definer to avoid RLS recursion)
create or replace function is_company_member(cid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from memberships
    where company_id=cid and user_id=auth.uid() and status='approved');
$$;

create or replace function has_company_role(cid uuid, roles member_role[]) returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from memberships
    where company_id=cid and user_id=auth.uid() and status='approved' and role = any(roles));
$$;

-- Enable RLS everywhere; every business table carries company_id for isolation.
alter table companies enable row level security;
alter table profiles enable row level security;
alter table memberships enable row level security;
alter table sites enable row level security;
alter table site_assignments enable row level security;
alter table materials enable row level security;
alter table daily_entries enable row level security;
alter table entry_materials enable row level security;
alter table entry_machines enable row level security;
alter table requirements enable row level security;
alter table attendance enable row level security;
alter table stock_movements enable row level security;
alter table files enable row level security;
alter table file_targets enable row level security;
alter table audit_log enable row level security;

-- Profiles: own row + same-company members can see names
create policy profiles_own on profiles for all using (id=auth.uid()) with check (id=auth.uid());

-- Memberships: user can request (pending), admin approves/assigns role
create policy memberships_select on memberships for select
  using (user_id=auth.uid() or is_company_member(company_id));
create policy memberships_request on memberships for insert
  with check (user_id=auth.uid() and status='pending');
create policy memberships_admin_update on memberships for update
  using (has_company_role(company_id, array['admin']::member_role[]));

-- Generic company-scoped read for approved members
create policy sites_read on sites for select using (is_company_member(company_id));
create policy materials_read on materials for select using (is_company_member(company_id));
create policy entries_read on daily_entries for select using (is_company_member(company_id));
create policy requirements_read on requirements for select using (is_company_member(company_id));
create policy attendance_read on attendance for select
  using (worker_id=auth.uid() or has_company_role(company_id, array['admin','supervisor']::member_role[]));

-- Writes: worker creates own entry/attendance/requirement; viewer cannot write
create policy entries_insert on daily_entries for insert
  with check (worker_id=auth.uid()
    and has_company_role(company_id, array['admin','supervisor','worker']::member_role[]));
create policy entries_update on daily_entries for update
  using (has_company_role(company_id, array['admin','supervisor']::member_role[])
         or (worker_id=auth.uid() and approval='pending'));
create policy attendance_insert on attendance for insert
  with check (has_company_role(company_id, array['admin','supervisor']::member_role[])
    or (worker_id=auth.uid()
    and has_company_role(company_id, array['worker']::member_role[])));
create policy attendance_update on attendance for update
  using (has_company_role(company_id, array['admin','supervisor']::member_role[])
         or (worker_id=auth.uid() and status='pending'));
create policy requirements_insert on requirements for insert
  with check (requested_by=auth.uid()
    and has_company_role(company_id, array['admin','supervisor','worker']::member_role[]));
create policy requirements_admin_update on requirements for update
  using (has_company_role(company_id, array['admin']::member_role[]));
create policy sites_admin_write on sites for all
  using (has_company_role(company_id, array['admin','supervisor']::member_role[]));
create policy materials_admin_write on materials for all
  using (has_company_role(company_id, array['admin','supervisor']::member_role[]));

-- Files: metadata visible to approved company members; only admin uploads.
-- Actual bytes: one-time signed URL only for a target user who has NOT
-- downloaded yet and only while status='available' (enforced in Edge Function
-- issuing the URL, which also stamps file_targets.downloaded_at).
create policy files_read on files for select using (is_company_member(company_id));
create policy files_admin_insert on files for insert
  with check (uploaded_by=auth.uid()
    and has_company_role(company_id, array['admin']::member_role[]));
create policy files_admin_update on files for update
  using (has_company_role(company_id, array['admin']::member_role[]));
create policy files_admin_delete on files for delete
  using (has_company_role(company_id, array['admin']::member_role[]));
-- Download log: user sees own row; admin sees all (pending list with name/ID
-- via join to profiles/memberships). Writes only via service-role Edge Function.
create policy file_targets_read on file_targets for select
  using (user_id=auth.uid() or has_company_role(company_id, array['admin']::member_role[]));
create policy file_targets_admin_insert on file_targets for insert
  with check (has_company_role(company_id, array['admin']::member_role[]));

-- Approval RPC: stock deducts ONLY on admin approval, once, in one transaction.
create or replace function approve_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e daily_entries%rowtype; m record;
begin
  select * into e from daily_entries where id=p_entry for update;
  if e is null or e.approval <> 'pending' then raise exception 'Entry not pending'; end if;
  if not has_company_role(e.company_id, array['admin']::member_role[]) then
    raise exception 'Admin only'; end if;
  if not e.stock_deducted then
    for m in select * from entry_materials where entry_id=p_entry loop
      if m.material_id is not null then
        update materials set balance = balance - m.qty where id=m.material_id;
        insert into stock_movements(company_id,material_id,entry_id,qty_delta,reason,created_by)
        values (e.company_id,m.material_id,p_entry,-m.qty,'Daily entry approved',auth.uid());
      end if;
    end loop;
  end if;
  update daily_entries set approval='approved',approved_by=auth.uid(),
    approved_at=now(),stock_deducted=true where id=p_entry;
  insert into audit_log(company_id,actor_id,action,entity,entity_id)
  values (e.company_id,auth.uid(),'approve','daily_entry',p_entry);
end $$;

-- Temporary-file erase flow (Edge Functions, service role):
--  * download-file: caller must be a file_target with downloaded_at IS NULL and
--    files.status='available' and not expired -> stamp downloaded_at, return
--    short-lived signed URL. If that was the last pending target, delete the
--    storage object, set status='erased', erase_reason='all-downloaded',
--    erased_at=now(), storage_path=NULL. Metadata + file_targets log remain.
--  * erase-file (admin): same object delete, erase_reason='admin-erased'.
--  * expire-files (daily cron): available files past expires_at -> object
--    delete, erase_reason='expired'. Re-upload = new files row + targets.
-- Storage buckets (both private):
--  * "site-photos": daily-entry photos, path {company_id}/{entry_id}/{filename}
--  * "site-files":  temporary drawings/docs, path {company_id}/{file_id}-{filename}
-- Storage policies: no direct client SELECT on site-files (signed URLs only via
-- Edge Function); INSERT/DELETE on site-files only for company admins / service
-- role; INSERT on site-photos only for admin/supervisor/worker of that company.

-- ===== Live app additions =====
-- Invite code default + uniqueness handled by unique constraint.
alter table companies alter column invite_code set default upper(substr(md5(random()::text),1,8));

-- Entry child tables policies (follow parent entry company).
alter table entry_materials enable row level security;
alter table entry_machines enable row level security;
create policy entry_materials_all on entry_materials for all
  using (exists(select 1 from daily_entries e where e.id=entry_id and is_company_member(e.company_id)))
  with check (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin','supervisor','worker']::member_role[])));
create policy entry_machines_all on entry_machines for all
  using (exists(select 1 from daily_entries e where e.id=entry_id and is_company_member(e.company_id)))
  with check (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin','supervisor','worker']::member_role[])));
create policy stock_movements_read on stock_movements for select using (is_company_member(company_id));
create policy companies_read on companies for select using (is_company_member(id));
create policy profiles_company_read on profiles for select
  using (id=auth.uid() or exists(select 1 from memberships m1
    join memberships m2 on m1.company_id=m2.company_id
    where m1.user_id=auth.uid() and m1.status='approved' and m2.user_id=profiles.id));

-- First admin creates company; workers join by invite code (pending approval).
create or replace function create_company(p_name text, p_site_name text default null, p_employee_id text default null)
returns companies language plpgsql security definer set search_path = public as $$
declare c companies%rowtype;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  insert into companies(name, created_by) values (p_name, auth.uid()) returning * into c;
  insert into memberships(company_id,user_id,role,status,employee_id,approved_by,approved_at)
  values (c.id, auth.uid(), 'admin', 'approved', p_employee_id, auth.uid(), now());
  if coalesce(trim(p_site_name),'') <> '' then
    insert into sites(company_id,name) values (c.id, trim(p_site_name));
  end if;
  return c;
end $$;

create or replace function join_company(p_invite_code text, p_role member_role default 'worker', p_employee_id text default null)
returns memberships language plpgsql security definer set search_path = public as $$
declare c companies%rowtype; m memberships%rowtype;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if p_role = 'admin' then raise exception 'Admin role cannot be requested'; end if;
  select * into c from companies where invite_code = upper(trim(p_invite_code));
  if c is null then raise exception 'Invalid invite code'; end if;
  insert into memberships(company_id,user_id,role,status,employee_id)
  values (c.id, auth.uid(), p_role, 'pending', p_employee_id)
  on conflict (company_id,user_id) do update
    set role=excluded.role, employee_id=excluded.employee_id,
        status=case when memberships.status='approved' then 'approved' else 'pending' end
  returning * into m;
  return m;
end $$;

-- Private storage buckets.
insert into storage.buckets(id,name,public) values
  ('site-files','site-files',false),('site-photos','site-photos',false)
on conflict (id) do nothing;

-- site-files: admin uploads into {company_id}/... ; no direct client download
-- (one-time signed URLs only from file-download Edge Function, service role).
create policy site_files_admin_insert on storage.objects for insert
  with check (bucket_id='site-files'
    and has_company_role(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end, array['admin']::member_role[]));
create policy site_files_admin_delete on storage.objects for delete
  using (bucket_id='site-files'
    and has_company_role(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end, array['admin']::member_role[]));
create policy site_photos_member_insert on storage.objects for insert
  with check (bucket_id='site-photos'
    and has_company_role(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end, array['admin','supervisor','worker']::member_role[]));
create policy site_photos_member_read on storage.objects for select
  using (bucket_id='site-photos'
    and is_company_member(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end));


-- Data API grants (RLS above is the real gate; anon gets nothing).
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
revoke all on all tables in schema public from anon;
grant execute on function is_company_member(uuid), has_company_role(uuid, member_role[]),
  approve_entry(uuid), create_company(text,text,text), join_company(text,member_role,text)
  to authenticated;
revoke execute on function is_company_member(uuid), has_company_role(uuid, member_role[]),
  approve_entry(uuid), create_company(text,text,text), join_company(text,member_role,text)
  from anon, public;
-- Supabase auto-RLS helper must not be callable via API.
revoke execute on function public.rls_auto_enable() from anon, authenticated, public;

alter table public.profiles add column if not exists designation text;
