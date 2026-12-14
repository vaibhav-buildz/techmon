begin;

create function techmon_private.managed_message_attachment(reference text)
returns text
language sql immutable strict
set search_path = ''
as $$
  select case when path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.][a-z0-9]{1,8}$'
    then path end
  from (select regexp_replace(regexp_replace(reference,
    '^https?://[^/]+/storage/v1/object/public/messages/', ''), '%2[fF]', '/', 'g') as path) as normalized;
$$;

create index messages_managed_attachment_idx
  on public.messages (techmon_private.managed_message_attachment(media_url))
  where media_url is not null;

-- Retain completed rows as tombstones. An expired worker can still reach the
-- Storage delete endpoint, so a collected object name must never be reused.
create table public.message_attachment_cleanup (
  object_name text primary key,
  lease_until timestamptz,
  completed_at timestamptz
);
alter table public.message_attachment_cleanup enable row level security;
revoke all on public.message_attachment_cleanup from public, anon, authenticated;
grant select, insert, update on public.message_attachment_cleanup to service_role;

create function techmon_private.allow_message_attachment_upload(path text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or split_part(path, '/', 1) <> auth.uid()::text then
    return false;
  end if;
  if techmon_private.managed_message_attachment(path) is null then
    return true;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(path, 18420));
  return not exists (select 1 from public.message_attachment_cleanup where object_name = path);
end;
$$;

revoke execute on function techmon_private.allow_message_attachment_upload(text) from public, anon;
grant execute on function techmon_private.allow_message_attachment_upload(text) to authenticated;

create policy "Message uploads cannot reuse collected object names"
  on storage.objects as restrictive for insert to authenticated
  with check (case when bucket_id = 'messages'
    then techmon_private.allow_message_attachment_upload(name) else true end);

-- Managed attachments use immutable names and non-upsert uploads.
create policy "Managed message attachments cannot be overwritten"
  on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'messages' or techmon_private.managed_message_attachment(name) is null)
  with check (bucket_id <> 'messages' or techmon_private.managed_message_attachment(name) is null);

create function techmon_private.guard_message_attachment_reference()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  path text := techmon_private.managed_message_attachment(new.media_url);
begin
  if path is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.media_url is not distinct from old.media_url and new.sender_id is not distinct from old.sender_id then
      return new;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(path, 18420));
  if split_part(path, '/', 1) <> new.sender_id::text
     or exists (select 1 from public.message_attachment_cleanup where object_name = path)
     or not exists (
       select 1 from storage.objects
       where bucket_id = 'messages' and name = path and owner_id = new.sender_id::text
     ) then
    raise exception 'Message attachment is no longer available or is not owned by the sender.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function techmon_private.guard_message_attachment_reference() from public, anon, authenticated;

create trigger guard_message_attachment_reference
  before insert or update of media_url, sender_id on public.messages
  for each row execute function techmon_private.guard_message_attachment_reference();

grant usage on schema techmon_private to service_role;

create function public.claim_orphan_message_attachments()
returns table (object_name text, lease_until timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  path text;
  cutoff timestamptz := statement_timestamp() - interval '24 hours';
begin
  for path in
    select obj.name
    from storage.objects as obj
    where obj.bucket_id = 'messages'
      and obj.name = techmon_private.managed_message_attachment(obj.name)
      and obj.owner_id = split_part(obj.name, '/', 1)
      and greatest(obj.created_at, obj.updated_at) <= cutoff
      and not exists (select 1 from public.message_attachment_cleanup q where q.object_name = obj.name)
      and not exists (select 1 from public.messages m where m.media_url is not null
        and techmon_private.managed_message_attachment(m.media_url) = obj.name)
    order by greatest(obj.created_at, obj.updated_at), obj.name
    limit 64
  loop
    if pg_try_advisory_xact_lock(hashtextextended(path, 18420)) then
      -- Re-read after the lock. A message or Storage transaction may have
      -- committed between the candidate scan and the lock acquisition.
      insert into public.message_attachment_cleanup (object_name)
      select obj.name
      from storage.objects as obj
      where obj.bucket_id = 'messages' and obj.name = path
        and obj.owner_id = split_part(path, '/', 1)
        and greatest(obj.created_at, obj.updated_at) <= cutoff
        and not exists (select 1 from public.messages m where m.media_url is not null
          and techmon_private.managed_message_attachment(m.media_url) = path)
      on conflict on constraint message_attachment_cleanup_pkey do nothing;
    end if;
  end loop;

  return query
  with available as (
    select q.object_name
    from public.message_attachment_cleanup as q
    where q.completed_at is null and (q.lease_until is null or q.lease_until <= statement_timestamp())
    order by q.lease_until nulls last, q.object_name
    limit 64
    for update skip locked
  )
  update public.message_attachment_cleanup as q
  set lease_until = clock_timestamp() + interval '5 minutes'
  from available
  where q.object_name = available.object_name
  returning q.object_name, q.lease_until;
end;
$$;

revoke execute on function public.claim_orphan_message_attachments() from public, anon, authenticated;
grant execute on function public.claim_orphan_message_attachments() to service_role;

commit;
