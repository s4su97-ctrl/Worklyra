-- Worklyra create-company fix (run in Supabase SQL Editor, Worklyra project)
-- Safe to re-run. Does not delete data.
alter table public.companies
  alter column invite_code set default upper(substr(md5(random()::text),1,8));

create or replace function public.create_company(p_name text, p_site_name text default null, p_employee_id text default null)
returns public.companies language plpgsql security definer set search_path = public as $$
declare c public.companies%rowtype;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Company name required'; end if;
  -- Idempotent: same admin + same company name returns existing company (no duplicates on retry)
  select co.* into c
  from public.companies co
  join public.memberships m on m.company_id = co.id
  where m.user_id = auth.uid() and m.role = 'admin' and m.status = 'approved'
    and lower(co.name) = lower(trim(p_name))
  order by co.created_at asc limit 1;
  if c.id is not null then
    if coalesce(trim(p_site_name),'') <> '' and not exists (
      select 1 from public.sites s where s.company_id = c.id and lower(s.name) = lower(trim(p_site_name))
    ) then
      insert into public.sites(company_id,name) values (c.id, trim(p_site_name));
    end if;
    return c;
  end if;
  insert into public.companies(name, created_by)
  values (trim(p_name), auth.uid()) returning * into c;
  insert into public.memberships(company_id,user_id,role,status,employee_id,job_role,approved_by,approved_at)
  values (c.id, auth.uid(), 'admin', 'approved', p_employee_id, 'Company Admin', auth.uid(), now())
  on conflict (company_id,user_id) do update
    set role='admin', status='approved', job_role='Company Admin',
        employee_id=coalesce(excluded.employee_id, public.memberships.employee_id);
  if coalesce(trim(p_site_name),'') <> '' then
    insert into public.sites(company_id,name) values (c.id, trim(p_site_name));
  end if;
  update public.profiles set job_role='Company Admin' where id = auth.uid();
  return c;
end $$;

grant execute on function public.create_company(text,text,text) to authenticated;
revoke execute on function public.create_company(text,text,text) from anon, public;
