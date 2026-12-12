-- Resolve the visible group IDs before aggregating membership under RLS.
create or replace function public.get_group_member_counts(group_ids uuid[])
returns table (group_id uuid, member_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  with visible_groups as materialized (
    select id
    from public.groups
    where id = any(group_ids)
      and techmon_private.can_view_group(id)
  )
  select team.id, count(member.user_id)
  from visible_groups as team
  left join public.group_members as member on member.group_id = team.id
  group by team.id
$$;
