-- 22_workshop_images_storage.sql
-- Workshop photos are uploaded to the public bucket `workshop-images` under
--   services/<service_id>/<file>
-- Production had the bucket but no storage policy for it, so every upload
-- from the registration form and the workshop dashboard was refused.
-- Additive only: creates the bucket if it is missing and adds policies.
-- (objects.name is qualified: a bare `name` inside the subquery would mean
-- services.name.)
-- Reading stays public (the bucket is public); only the workshop owner
-- (or an admin) can add or remove files in that workshop's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workshop-images', 'workshop-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists workshop_images_owner_insert on storage.objects;
create policy workshop_images_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'workshop-images'
    and (storage.foldername(name))[1] = 'services'
    and (
      public.is_admin()
      or exists (
        select 1 from public.services s
        where s.id::text = (storage.foldername(objects.name))[2]
          and s.user_id = auth.uid()
      )
    )
  );

drop policy if exists workshop_images_owner_delete on storage.objects;
create policy workshop_images_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'workshop-images'
    and (storage.foldername(name))[1] = 'services'
    and (
      public.is_admin()
      or exists (
        select 1 from public.services s
        where s.id::text = (storage.foldername(objects.name))[2]
          and s.user_id = auth.uid()
      )
    )
  );

-- Rollback:
--   drop policy workshop_images_owner_insert on storage.objects;
--   drop policy workshop_images_owner_delete on storage.objects;
