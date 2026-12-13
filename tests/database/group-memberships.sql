begin;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'owner@example.test'),
  ('20000000-0000-0000-0000-000000000002', 'reader@example.test');

insert into public.profiles (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Owner'),
  ('20000000-0000-0000-0000-000000000002', 'Reader')
on conflict (id) do nothing;

set local role authenticated;
set local "request.jwt.claim.sub" = '10000000-0000-0000-0000-000000000001';
do $$
begin
  insert into public.groups (id, created_by, name, is_private) values
    ('b0000000-0000-0000-0000-000000000001', auth.uid(), 'Public test group', false),
    ('b0000000-0000-0000-0000-000000000002', auth.uid(), 'Private test group', true);

  if (select count(*) from public.group_members where user_id = auth.uid() and role = 'admin') <> 2 then
    raise exception 'DB-15 creator membership was not created';
  end if;
end $$;

set local "request.jwt.claim.sub" = '20000000-0000-0000-0000-000000000002';
do $$
begin
  if exists (select 1 from public.groups where id = 'b0000000-0000-0000-0000-000000000002')
     or exists (select 1 from public.group_members where group_id = 'b0000000-0000-0000-0000-000000000002') then
    raise exception 'DB-16 private group or membership visibility is incorrect';
  end if;

  begin
    insert into public.group_members (group_id, user_id, role)
    values ('b0000000-0000-0000-0000-000000000002', auth.uid(), 'member');
    raise exception 'DB-17 private group join was not denied';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.group_members (group_id, user_id, role)
    values ('b0000000-0000-0000-0000-000000000001', auth.uid(), 'admin');
    raise exception 'DB-18 public group role restriction failed';
  exception when insufficient_privilege then null;
  end;

  insert into public.group_members (group_id, user_id, role)
  values ('b0000000-0000-0000-0000-000000000001', auth.uid(), 'member');

  if not exists (select 1 from public.group_members where user_id = auth.uid() and role = 'member') then
    raise exception 'DB-19 regular public group join failed';
  end if;
end $$;

rollback;
