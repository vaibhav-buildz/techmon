-- Test fixture only. Shape an empty bootstrap to match selected documented
-- production differences, then seed records before running forward migrations.
alter table public.story_views rename column user_id to viewer_id;
alter table public.story_views add column viewed_at timestamptz;
alter table public.group_members rename column created_at to joined_at;
alter table public.messages add column if not exists deleted boolean default false;
alter table public.messages add column if not exists reply_to_id uuid references public.messages(id);
delete from storage.buckets where id in ('groups', 'projects');

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'legacy-owner@example.test'),
  ('20000000-0000-0000-0000-000000000002', 'legacy-viewer@example.test');
insert into public.groups (id, name, created_by) values
  ('40000000-0000-0000-0000-000000000004', 'Legacy group', '10000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id, role, joined_at) values
  ('40000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','admin','2024-01-01');
insert into public.stories (id, user_id, media_url, expires_at) values
  ('50000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','https://example.test/story.png',now()+interval '1 hour');
insert into public.story_views (story_id, viewer_id, viewed_at) values
  ('50000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000002','2024-01-02');
insert into public.conversations (id, user1_id, user2_id) values
  ('60000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002');
insert into public.messages (id, conversation_id, sender_id, content) values
  ('70000000-0000-0000-0000-000000000007','60000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','Legacy message');
insert into public.messages (conversation_id, sender_id, reply_to_id, content) values
  ('60000000-0000-0000-0000-000000000006','20000000-0000-0000-0000-000000000002','70000000-0000-0000-0000-000000000007','Legacy reply');

-- Model the reviewed additive reconciliation prerequisite. Applying the bucket
-- limit migration alone cannot provision buckets missing from the legacy catalog.
insert into storage.buckets (id, name, public) values ('groups','groups',true), ('projects','projects',true)
on conflict (id) do nothing;
