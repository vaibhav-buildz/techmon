-- Keep visibility and membership counting as separate lookups under caller RLS.
create or replace function public.get_group_member_counts(group_ids uuid[])
returns table (group_id uuid, member_count bigint)
language sql stable security invoker
set search_path = ''
set jit = off
as $$
  with visible_groups as materialized (
    select id
    from public.groups
    where id = any(group_ids)
      and techmon_private.can_view_group(id)
  )
  select team.id, (
    select count(*)
    from public.group_members as member
    where member.group_id = team.id
  )
  from visible_groups as team
$$;
