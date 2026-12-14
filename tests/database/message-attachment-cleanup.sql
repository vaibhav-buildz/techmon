begin;

insert into auth.users (id, email) values
  ('80000000-0000-0000-0000-000000000001', 'cleanup-owner@example.test'),
  ('80000000-0000-0000-0000-000000000002', 'cleanup-reader@example.test');
insert into public.conversations (id, user1_id, user2_id) values
  ('80000000-0000-0000-0000-000000000003', '80000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000002');

insert into storage.objects (bucket_id, name, owner_id, created_at, updated_at)
select 'messages', '80000000-0000-0000-0000-000000000001/90000000-0000-0000-0000-00000000000' || n || '.pdf',
  '80000000-0000-0000-0000-00000000000' || case when n = 4 then '2' else '1' end,
  now() - interval '2 days', case when n = 3 then now() else now() - interval '2 days' end
from generate_series(1, 5) n;

insert into public.messages (conversation_id, sender_id, media_url)
values ('80000000-0000-0000-0000-000000000003', '80000000-0000-0000-0000-000000000001',
  'https://fixture.example.test/storage/v1/object/public/messages/80000000-0000-0000-0000-000000000001%2F90000000-0000-0000-0000-000000000002.pdf');

set local role authenticated;
set local "request.jwt.claim.sub" = '80000000-0000-0000-0000-000000000001';
do $$
begin
  begin
    perform public.claim_orphan_message_attachments();
    raise exception 'Authenticated caller claimed cleanup';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role service_role;
do $$
declare
  claimed text[];
begin
  select array_agg(object_name order by object_name) into claimed from public.claim_orphan_message_attachments();
  if claimed is distinct from array[
    '80000000-0000-0000-0000-000000000001/90000000-0000-0000-0000-000000000001.pdf',
    '80000000-0000-0000-0000-000000000001/90000000-0000-0000-0000-000000000005.pdf'
  ] then raise exception 'Unexpected initial claims %', claimed; end if;
  if exists (select 1 from public.claim_orphan_message_attachments()) then
    raise exception 'An active lease was issued twice';
  end if;
  update public.message_attachment_cleanup set completed_at = now() where object_name like '%001.pdf';
  update public.message_attachment_cleanup set lease_until = now() - interval '1 minute' where object_name like '%005.pdf';
  select array_agg(object_name) into claimed from public.claim_orphan_message_attachments();
  if claimed is distinct from array[
    '80000000-0000-0000-0000-000000000001/90000000-0000-0000-0000-000000000005.pdf'
  ] then raise exception 'An expired lease did not retry independently %', claimed; end if;
end $$;
reset role;

set local role authenticated;
do $$
begin
  begin
    insert into public.messages (conversation_id, sender_id, media_url)
    values ('80000000-0000-0000-0000-000000000003', '80000000-0000-0000-0000-000000000001',
      '80000000-0000-0000-0000-000000000001/90000000-0000-0000-0000-000000000005.pdf');
    raise exception 'An attachment was referenced after cleanup claimed it';
  exception when check_violation then null;
  end;
end $$;
rollback;
