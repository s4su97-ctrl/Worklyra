-- Worklyra Log permission migration (run in Supabase SQL Editor when ready)
-- Rule: Labour/worker sees ONLY own work/log/attendance, never other people's.
-- Supervisor & above (supervisor/admin; future engineer/pm roles map here)
-- view the team date-wise log. Edit/approve Admin only.
-- History: app loads entry_date >= today-35 days (at least one month).

drop policy if exists entries_read on daily_entries;
create policy entries_read on daily_entries for select
  using (
    worker_id = auth.uid()
    or has_company_role(company_id, array['admin','supervisor']::member_role[])
  );

drop policy if exists entries_update on daily_entries;
create policy entries_update on daily_entries for update
  using (has_company_role(company_id, array['admin']::member_role[]))
  with check (has_company_role(company_id, array['admin']::member_role[]));

-- Child rows follow the same visibility as their parent entry.
drop policy if exists entry_materials_all on entry_materials;
create policy entry_materials_read on entry_materials for select
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and (e.worker_id=auth.uid()
      or has_company_role(e.company_id, array['admin','supervisor']::member_role[]))));
create policy entry_materials_insert on entry_materials for insert
  with check (exists(select 1 from daily_entries e where e.id=entry_id
    and e.worker_id=auth.uid()));
create policy entry_materials_admin_write on entry_materials for update
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin']::member_role[])));
create policy entry_materials_admin_delete on entry_materials for delete
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin']::member_role[])));

drop policy if exists entry_machines_all on entry_machines;
create policy entry_machines_read on entry_machines for select
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and (e.worker_id=auth.uid()
      or has_company_role(e.company_id, array['admin','supervisor']::member_role[]))));
create policy entry_machines_insert on entry_machines for insert
  with check (exists(select 1 from daily_entries e where e.id=entry_id
    and e.worker_id=auth.uid()));
create policy entry_machines_admin_write on entry_machines for update
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin']::member_role[])));
create policy entry_machines_admin_delete on entry_machines for delete
  using (exists(select 1 from daily_entries e where e.id=entry_id
    and has_company_role(e.company_id, array['admin']::member_role[])));

-- Attendance already follows this rule in schema.sql:
-- attendance_read = own row OR admin/supervisor.
