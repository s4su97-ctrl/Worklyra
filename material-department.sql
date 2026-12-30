-- Worklyra: department tag for uploaded material lists.
-- Run once in Supabase SQL Editor (Worklyra project).
-- After this, Engineer/Supervisor uploaded materials appear only in
-- that department's labour entry form, auto-updated in running app.
alter table materials add column if not exists department text;
-- Supervisor (Engineer/PM map to supervisor role) can write materials:
drop policy if exists materials_admin_write on materials;
create policy materials_admin_write on materials for all
  using (has_company_role(company_id, array['admin','supervisor']::member_role[]))
  with check (has_company_role(company_id, array['admin','supervisor']::member_role[]));
