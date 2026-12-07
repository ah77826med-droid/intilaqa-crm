-- INTILAQA CRM: public customer download for the approved project masterplan
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-files', 'project-files', true, 20971520, array['application/pdf'])
on conflict (id) do update
set public = true, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

drop policy if exists "project_plan_read_public" on storage.objects;
create policy "project_plan_read_public"
on storage.objects for select
using (bucket_id = 'project-files');

drop policy if exists "project_plan_upload_owner" on storage.objects;
create policy "project_plan_upload_owner"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'project-files'
  and name = 'alirtqaa/masterplan.pdf'
  and public.has_app_role(array['owner']::public.app_role[])
);

drop policy if exists "project_plan_update_owner" on storage.objects;
create policy "project_plan_update_owner"
on storage.objects for update to authenticated
using (
  bucket_id = 'project-files'
  and name = 'alirtqaa/masterplan.pdf'
  and public.has_app_role(array['owner']::public.app_role[])
)
with check (
  bucket_id = 'project-files'
  and name = 'alirtqaa/masterplan.pdf'
  and public.has_app_role(array['owner']::public.app_role[])
);

drop policy if exists "project_plan_delete_owner" on storage.objects;
create policy "project_plan_delete_owner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'project-files'
  and name = 'alirtqaa/masterplan.pdf'
  and public.has_app_role(array['owner']::public.app_role[])
);
