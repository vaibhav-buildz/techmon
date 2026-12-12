-- Run against a disposable database after applying the TechMon migrations.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'owner@example.test'),
  ('20000000-0000-0000-0000-000000000002', 'moderator@example.test'),
  ('30000000-0000-0000-0000-000000000003', 'reader@example.test');

insert into public.profiles (id, name, is_admin) values
  ('10000000-0000-0000-0000-000000000001', 'Owner', false),
  ('20000000-0000-0000-0000-000000000002', 'Moderator', true),
  ('30000000-0000-0000-0000-000000000003', 'Reader', false)
on conflict (id) do update set is_admin = excluded.is_admin;

insert into public.posts (id, user_id, content, archived) values
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Archived test post', true),
  ('a0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Public test post', false);

set local role authenticated;
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
do $$
begin
  update public.profiles set headline = 'Edited' where id = auth.uid();
  if not found then raise exception 'DB-01 owner profile edit failed'; end if;

  begin
    update public.profiles set is_admin = true where id = auth.uid();
    raise exception 'DB-02 moderation flag guard failed';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.set_profile_moderation('30000000-0000-0000-0000-000000000003', null, true);
    raise exception 'DB-03 moderation RPC role check failed';
  exception when insufficient_privilege then null;
  end;

  if not exists (select 1 from public.posts where id = 'a0000000-0000-0000-0000-000000000001') then
    raise exception 'DB-04 owner archive visibility failed';
  end if;
end $$;

set local "request.jwt.claim.sub" = '30000000-0000-0000-0000-000000000003';
do $$
begin
  if exists (select 1 from public.posts where id = 'a0000000-0000-0000-0000-000000000001')
     or not exists (select 1 from public.posts where id = 'a0000000-0000-0000-0000-000000000002') then
    raise exception 'DB-05 reader post visibility failed';
  end if;
end $$;

set local "request.jwt.claim.sub" = '20000000-0000-0000-0000-000000000002';
do $$
begin
  perform public.set_profile_moderation('30000000-0000-0000-0000-000000000003', null, true);
  if not exists (select 1 from public.profiles where id = '30000000-0000-0000-0000-000000000003' and is_banned) then
    raise exception 'DB-06 moderator update failed';
  end if;

  if not exists (select 1 from public.posts where id = 'a0000000-0000-0000-0000-000000000001') then
    raise exception 'DB-07 moderator archive visibility failed';
  end if;
end $$;

reset role;
do $$
begin
  if to_regprocedure('public.cleanup_expired_stories()') is not null
     and (has_function_privilege('anon', 'public.cleanup_expired_stories()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.cleanup_expired_stories()', 'EXECUTE')
       or not has_function_privilege('service_role', 'public.cleanup_expired_stories()', 'EXECUTE')) then
    raise exception 'DB-08 cleanup RPC execute grants are incorrect';
  end if;
end $$;

rollback;
