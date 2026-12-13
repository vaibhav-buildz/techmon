begin;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'sender@example.test'),
  ('20000000-0000-0000-0000-000000000002', 'recipient@example.test'),
  ('30000000-0000-0000-0000-000000000003', 'reader@example.test');

insert into public.profiles (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Sender'),
  ('20000000-0000-0000-0000-000000000002', 'Recipient'),
  ('30000000-0000-0000-0000-000000000003', 'Reader')
on conflict (id) do nothing;

insert into public.conversations (id, user1_id, user2_id) values
  ('c0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');

insert into public.messages (conversation_id, sender_id, media_url, deleted) values
  ('c0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001/file.pdf', false),
  ('c0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'https://example.test/storage/v1/object/public/messages/10000000-0000-0000-0000-000000000001/legacy.mp4', false),
  ('c0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001/unsent.jpg', true);

insert into storage.objects (bucket_id, name) values
  ('messages', '10000000-0000-0000-0000-000000000001/file.pdf'),
  ('messages', '10000000-0000-0000-0000-000000000001/legacy.mp4'),
  ('messages', '10000000-0000-0000-0000-000000000001/unsent.jpg');

insert into public.groups (id, name, created_by, is_private) values
  ('b0000000-0000-0000-0000-000000000001', 'Public test group', '10000000-0000-0000-0000-000000000001', false),
  ('b0000000-0000-0000-0000-000000000002', 'Private test group', '10000000-0000-0000-0000-000000000001', true);

insert into public.group_members (group_id, user_id) values
  ('b0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001') on conflict (group_id, user_id) do nothing;

insert into public.posts (id, user_id, content) values
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Count test post');

insert into public.likes (post_id, user_id) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');

set local role authenticated;
set local "request.jwt.claim.sub" = '20000000-0000-0000-0000-000000000002';
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'messages') <> 2 then
    raise exception 'DB-09 recipient should see both active attachments';
  end if;
  if exists (select 1 from storage.objects where name like '%/unsent.jpg') then
    raise exception 'DB-10 recipient should not see unsent attachments';
  end if;
end $$;

set local "request.jwt.claim.sub" = '30000000-0000-0000-0000-000000000003';
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'messages') then
    raise exception 'DB-11 unrelated users should not see attachments';
  end if;

  if (select sum(member_count) from public.get_group_member_counts(array[
    'b0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'
  ]::uuid[])) is distinct from 1::numeric then
    raise exception 'DB-12 public group count or private group exclusion failed';
  end if;

  if not exists (
    select 1 from public.get_post_counts(array['a0000000-0000-0000-0000-000000000001']::uuid[])
    where like_count = 1 and comment_count = 0
  ) then
    raise exception 'DB-13 post counts are incorrect';
  end if;
end $$;

reset role;
do $$
begin
  if (select public from storage.buckets where id = 'messages') is distinct from false
     or (select count(*) from pg_publication_tables where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename in ('messages', 'notifications')) <> 2 then
    raise exception 'DB-14 private bucket or Realtime publication configuration is incorrect';
  end if;
end $$;

rollback;
