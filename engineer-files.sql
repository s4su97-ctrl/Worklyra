-- Engineer (supervisor permission) file upload/edit: run in Supabase SQL Editor
drop policy if exists files_admin_insert on files;
create policy files_admin_insert on files for insert
  with check (uploaded_by=auth.uid()
    and has_company_role(company_id, array['admin','supervisor']::member_role[]));
drop policy if exists files_admin_update on files;
create policy files_admin_update on files for update
  using (has_company_role(company_id, array['admin','supervisor']::member_role[]));
drop policy if exists files_admin_delete on files;
create policy files_admin_delete on files for delete
  using (has_company_role(company_id, array['admin','supervisor']::member_role[]));
drop policy if exists site_files_admin_insert on storage.objects;
create policy site_files_admin_insert on storage.objects for insert
  with check (bucket_id='site-files'
    and has_company_role(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end, array['admin','supervisor']::member_role[]));
drop policy if exists site_files_admin_delete on storage.objects;
create policy site_files_admin_delete on storage.objects for delete
  using (bucket_id='site-files'
    and has_company_role(case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then (storage.foldername(name))[1]::uuid end, array['admin','supervisor']::member_role[]));
