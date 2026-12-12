begin;

alter table public.profiles
  add column if not exists github_url text,
  add column if not exists linkedin_url text,
  add column if not exists organization text,
  add column if not exists portfolio_url text,
  add column if not exists resume_url text;
alter table public.group_posts add column if not exists type text default 'text';
alter table public.login_history
  add column if not exists user_agent text,
  add column if not exists location text;
alter table public.notifications
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists comment_id uuid references public.comments(id) on delete cascade;

insert into storage.buckets (id, name, public)
values ('projects', 'projects', true), ('groups', 'groups', true), ('resumes', 'resumes', true)
on conflict (id) do nothing;

create policy "Published resumes can be read"
on storage.objects for select using (bucket_id = 'resumes');

create policy "Resume upload requires an owned folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'resumes' and split_part(name, '/', 1) = (select auth.uid())::text);

create policy "Resume replacement requires an owned folder"
on storage.objects for update to authenticated
using (bucket_id = 'resumes' and split_part(name, '/', 1) = (select auth.uid())::text)
with check (bucket_id = 'resumes' and split_part(name, '/', 1) = (select auth.uid())::text);

create policy "Resume deletion requires an owned folder"
on storage.objects for delete to authenticated
using (bucket_id = 'resumes' and split_part(name, '/', 1) = (select auth.uid())::text);

create view public.trending_hashtags_view with (security_invoker = true) as
select hashtag.id, hashtag.tag, count(*) as post_count
from public.hashtags as hashtag
join public.post_hashtags as link on link.hashtag_id = hashtag.id
join public.posts as post on post.id = link.post_id
where post.archived is not true
group by hashtag.id, hashtag.tag
order by post_count desc, hashtag.tag;

grant select on public.trending_hashtags_view to anon, authenticated;

commit;
