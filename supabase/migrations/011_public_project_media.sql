-- Public media gallery for Al-Irtqaa project. Owners upload photos/videos; visitors can view without signing in.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('project-media','project-media',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public=true,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "project_media_public_read" on storage.objects;
create policy "project_media_public_read" on storage.objects
for select using (bucket_id='project-media');

drop policy if exists "project_media_owner_upload" on storage.objects;
create policy "project_media_owner_upload" on storage.objects
for insert to authenticated
with check (bucket_id='project-media' and public.has_app_role(array['owner']::public.app_role[]));

drop policy if exists "project_media_owner_delete" on storage.objects;
create policy "project_media_owner_delete" on storage.objects
for delete to authenticated
using (bucket_id='project-media' and public.has_app_role(array['owner']::public.app_role[]));
