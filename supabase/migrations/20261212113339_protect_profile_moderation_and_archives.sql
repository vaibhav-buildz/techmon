begin;

create or replace function public.protect_profile_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.is_admin is true or new.is_banned is true then
        raise exception 'Moderation flags require administrative access' using errcode = '42501';
      end if;
    elsif new.is_admin is distinct from old.is_admin or new.is_banned is distinct from old.is_banned then
      raise exception 'Moderation flags require administrative access' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_profile_moderation() from public, anon, authenticated;

drop trigger if exists protect_profile_moderation on public.profiles;
create trigger protect_profile_moderation
before insert or update on public.profiles
for each row execute function public.protect_profile_moderation();

create or replace function public.set_profile_moderation(
  target_profile uuid,
  admin_status boolean default null,
  banned_status boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() = target_profile or not exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin is true and is_banned is not true
  ) then
    raise exception 'Administrative access required' using errcode = '42501';
  end if;

  update public.profiles
  set is_admin = coalesce(admin_status, is_admin),
      is_banned = coalesce(banned_status, is_banned)
  where id = target_profile;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.set_profile_moderation(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_profile_moderation(uuid, boolean, boolean) to authenticated;

-- Restrictive policies also apply to existing permissive policies with different names.
drop policy if exists "Archived posts require owner or moderator" on public.posts;
create policy "Archived posts require owner or moderator"
on public.posts as restrictive for select
using (
  archived is not true
  or user_id = (select auth.uid())
  or exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_admin is true and is_banned is not true
  )
);

do $$
begin
  if to_regprocedure('public.cleanup_expired_stories()') is not null then
    revoke execute on function public.cleanup_expired_stories() from public, anon, authenticated;
    grant execute on function public.cleanup_expired_stories() to service_role;
    alter function public.cleanup_expired_stories() set search_path = '';
  end if;
end;
$$;

commit;
