begin;

update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
where id = 'avatars';

update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf']
where id = 'resumes';

update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
where id in ('posts', 'stories', 'projects', 'groups');

update storage.buckets set file_size_limit = 52428800 where id = 'messages';

create policy "New application media must use the uploader folder"
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id not in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes')
  or split_part(name, '/', 1) = (select auth.uid())::text
);

create policy "Application media updates require ownership"
on storage.objects as restrictive for update to authenticated
using (
  bucket_id not in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes')
  or owner_id = (select auth.uid())::text
)
with check (
  bucket_id not in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes')
  or (owner_id = (select auth.uid())::text and split_part(name, '/', 1) = (select auth.uid())::text)
);

create policy "Application media deletions require ownership"
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id not in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes')
  or owner_id = (select auth.uid())::text
);

create policy "Application users can add owned media"
on storage.objects for insert to authenticated
with check (bucket_id in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes'));

create policy "Application uploaders can update owned media"
on storage.objects for update to authenticated
using (bucket_id in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes'))
with check (bucket_id in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes'));

create policy "Application uploaders can delete owned media"
on storage.objects for delete to authenticated
using (bucket_id in ('avatars', 'posts', 'stories', 'projects', 'groups', 'resumes'));

commit;
