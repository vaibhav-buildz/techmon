begin;

-- Keep the membership lookup outside group_members' RLS evaluation.
create function techmon_private.can_remove_group_member(target_group uuid, target_user uuid, target_role text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.groups as team
    left join public.group_members as actor
      on actor.group_id = team.id and actor.user_id = (select auth.uid())
    where team.id = target_group
      and team.created_by <> target_user
      and (
        team.created_by = (select auth.uid())
        or actor.role = 'admin'
        or (actor.role = 'moderator' and target_role = 'member')
      )
  );
$$;

revoke execute on function techmon_private.can_remove_group_member(uuid, uuid, text) from public, anon;
grant execute on function techmon_private.can_remove_group_member(uuid, uuid, text) to authenticated;

drop policy if exists "Users can leave or admins can remove members" on public.group_members;
drop policy if exists "Users can leave groups" on public.group_members;

create policy "Users can leave and group moderators can remove members"
on public.group_members for delete to authenticated
using (
  user_id = (select auth.uid())
  or techmon_private.can_remove_group_member(group_id, user_id, role)
);

commit;
