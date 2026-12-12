begin;

create policy "Senders can request unsend"
on public.messages for update to authenticated
using (sender_id = (select auth.uid()))
with check (sender_id = (select auth.uid()));

create function techmon_private.limit_message_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;

  if (to_jsonb(new) - 'read' - 'deleted') is distinct from (to_jsonb(old) - 'read' - 'deleted') then
    raise exception 'Message fields are immutable' using errcode = '42501';
  end if;

  if new.deleted is distinct from old.deleted then
    if old.sender_id is distinct from auth.uid() or new.deleted is not true
       or old.created_at <= now() - interval '1 hour' or new.read is distinct from old.read then
      raise exception 'Unsend requires the original sender within one hour' using errcode = '42501';
    end if;
    new.content := null;
    new.media_url := null;
  elsif new.read is distinct from old.read then
    if old.sender_id = auth.uid() or new.read is not true then
      raise exception 'Only recipients can mark a message read' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function techmon_private.limit_message_edit() from public, anon, authenticated;
create trigger limit_message_edit before update on public.messages
for each row execute function techmon_private.limit_message_edit();

create function public.vote_on_message(target_message uuid, option_index integer)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  poll jsonb;
begin
  if not techmon_private.account_can_access() then
    raise exception 'Account access required' using errcode = '42501';
  end if;

  select message.content::jsonb into poll
  from public.messages as message
  join public.conversations as conversation on conversation.id = message.conversation_id
  where message.id = target_message and message.media_type = 'poll' and message.deleted is not true
    and auth.uid() in (conversation.user1_id, conversation.user2_id)
  for update of message;

  if not found then raise exception 'Poll unavailable' using errcode = '42501'; end if;
  if jsonb_typeof(poll->'options') is distinct from 'array' or option_index is null
     or option_index < 0 or option_index >= jsonb_array_length(poll->'options') then
    raise exception 'Invalid poll option' using errcode = '22023';
  end if;

  if jsonb_typeof(poll->'votes') is distinct from 'object' then
    poll := jsonb_set(poll, '{votes}', '{}'::jsonb);
  end if;
  poll := jsonb_set(poll, array['votes', auth.uid()::text], to_jsonb(option_index));

  update public.messages set content = poll::text where id = target_message;
  return poll::text;
end;
$$;

revoke execute on function public.vote_on_message(uuid, integer) from public, anon;
grant execute on function public.vote_on_message(uuid, integer) to authenticated;

create function techmon_private.limit_notification_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and
     (to_jsonb(new) - 'read') is distinct from (to_jsonb(old) - 'read') then
    raise exception 'Only notification read status can be changed' using errcode = '42501';
  end if;
  return new;
end
$$;

revoke execute on function techmon_private.limit_notification_edit() from public, anon, authenticated;
create trigger limit_notification_edit before update on public.notifications
for each row execute function techmon_private.limit_notification_edit();

commit;
