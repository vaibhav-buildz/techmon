begin;

create function techmon_private.account_can_access()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and not exists (
    select 1 from public.profiles where id = auth.uid() and is_banned is true
  )
$$;

revoke execute on function techmon_private.account_can_access() from public, anon;
grant execute on function techmon_private.account_can_access() to authenticated;

create function public.account_can_access()
returns boolean
language sql stable
set search_path = ''
as $$ select techmon_private.account_can_access() $$;

revoke execute on function public.account_can_access() from public, anon;
grant execute on function public.account_can_access() to authenticated;

do $$
declare
  relation text;
begin
  foreach relation in array array[
    'profiles', 'posts', 'follows', 'likes', 'comments', 'comment_likes',
    'hashtags', 'post_hashtags', 'stories', 'story_views', 'highlights', 'highlight_stories',
    'collections', 'saved_posts', 'conversations', 'messages', 'notifications', 'login_history',
    'reports', 'projects', 'job_listings', 'job_applications', 'groups', 'group_members', 'group_posts'
  ] loop
    execute format(
      'create policy "Account must be active" on public.%I as restrictive for all to authenticated
      using ((select techmon_private.account_can_access())) with check ((select techmon_private.account_can_access()))',
      relation
    );
  end loop;
end
$$;

-- Replace the legacy self-referencing membership INSERT policy.
drop policy if exists "Users can join public groups or admins can add members" on public.group_members;
drop policy if exists "Users can join groups" on public.group_members;
drop policy if exists "Direct group joins require a public group and member role" on public.group_members;

create function techmon_private.can_join_group(target_group uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.groups where id = target_group and is_private is not true)
$$;
revoke execute on function techmon_private.can_join_group(uuid) from public, anon;
grant execute on function techmon_private.can_join_group(uuid) to authenticated;

create policy "Users can join public groups as members" on public.group_members for insert to authenticated
with check (user_id = (select auth.uid()) and role = 'member' and techmon_private.can_join_group(group_id));

create policy "Storage account must be active"
on storage.objects as restrictive for all to authenticated
using ((select techmon_private.account_can_access()))
with check ((select techmon_private.account_can_access()));

commit;
