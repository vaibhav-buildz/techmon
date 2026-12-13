begin;

create or replace function public.get_group_member_counts(group_ids uuid[])
returns table (group_id uuid, member_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  select team.id, count(member.user_id)
  from public.groups as team
  left join public.group_members as member on member.group_id = team.id
  where team.id = any(group_ids)
    and (
      team.is_private is not true
      or team.created_by = (select auth.uid())
      or exists (
        select 1 from public.group_members as own_membership
        where own_membership.group_id = team.id
          and own_membership.user_id = (select auth.uid())
      )
    )
  group by team.id
$$;

create or replace function public.get_post_counts(post_ids uuid[])
returns table (post_id uuid, like_count bigint, comment_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  select post.id,
    (select count(*) from public.likes as reaction where reaction.post_id = post.id),
    (select count(*) from public.comments as reply where reply.post_id = post.id)
  from public.posts as post
  where post.id = any(post_ids)
$$;

revoke execute on function public.get_group_member_counts(uuid[]) from public;
grant execute on function public.get_group_member_counts(uuid[]) to anon, authenticated;
revoke execute on function public.get_post_counts(uuid[]) from public;
grant execute on function public.get_post_counts(uuid[]) to authenticated;

do $$
declare
  relation_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    foreach relation_name in array array['messages', 'notifications'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = relation_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', relation_name);
      end if;
    end loop;
  end if;
end;
$$;

commit;
