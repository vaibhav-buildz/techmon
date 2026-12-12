begin;

create schema if not exists techmon_private;

create or replace function techmon_private.can_view_group(target_group uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.groups as team
    where team.id = target_group
      and (
        team.is_private is not true
        or team.created_by = auth.uid()
        or exists (
          select 1 from public.group_members as membership
          where membership.group_id = team.id and membership.user_id = auth.uid()
        )
      )
  )
$$;

grant usage on schema techmon_private to anon, authenticated;
revoke execute on function techmon_private.can_view_group(uuid) from public;
grant execute on function techmon_private.can_view_group(uuid) to anon, authenticated;

create policy "Group details require visibility"
on public.groups as restrictive for select
using (techmon_private.can_view_group(id) or created_by = (select auth.uid()));

create policy "Creators can view their groups"
on public.groups for select to authenticated
using (created_by = (select auth.uid()));

create policy "Group member lists require visibility"
on public.group_members as restrictive for select
using (techmon_private.can_view_group(group_id));

create policy "Group posts require visibility"
on public.group_posts as restrictive for select
using (techmon_private.can_view_group(group_id));

create policy "Direct group joins require a public group and member role"
on public.group_members as restrictive for insert
with check (
  user_id = (select auth.uid())
  and role = 'member'
  and exists (
    select 1 from public.groups as team where team.id = group_members.group_id and team.is_private is not true
  )
);

create or replace function techmon_private.add_group_creator_membership()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.created_by, 'admin')
  on conflict (group_id, user_id) do nothing;
  return new;
end;
$$;

revoke execute on function techmon_private.add_group_creator_membership() from public, anon, authenticated;
create trigger add_group_creator_membership
after insert on public.groups
for each row execute function techmon_private.add_group_creator_membership();

commit;
