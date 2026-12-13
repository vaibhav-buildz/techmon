begin;

alter table public.messages
  add column if not exists deleted boolean default false,
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null;

-- Supabase serves private objects only after a storage policy authorizes the request.
update storage.buckets set public = false where id = 'messages';

create policy "Message attachments require authorization"
on storage.objects as restrictive for select
using (
  bucket_id <> 'messages'
  or split_part(name, '/', 1) = (select auth.uid())::text
  or exists (
    select 1
    from public.messages as message
    join public.conversations as conversation on conversation.id = message.conversation_id
    where message.deleted is not true
      and (select auth.uid()) in (conversation.user1_id, conversation.user2_id)
      and split_part(storage.objects.name, '/', 1) = message.sender_id::text
      and (
        message.media_url = storage.objects.name
        or (
          message.media_url like 'https://%/storage/v1/object/public/messages/%'
          and split_part(message.media_url, '/storage/v1/object/public/messages/', 2) = storage.objects.name
        )
      )
  )
);

create policy "Authenticated users can read authorized message attachments"
on storage.objects for select to authenticated
using (bucket_id = 'messages');

create policy "Message uploads require an owned folder"
on storage.objects as restrictive for insert
with check (bucket_id <> 'messages' or split_part(name, '/', 1) = (select auth.uid())::text);

create policy "Authenticated users can upload message attachments"
on storage.objects for insert to authenticated
with check (bucket_id = 'messages');

create policy "Only uploaders can delete message attachments"
on storage.objects as restrictive for delete
using (bucket_id <> 'messages' or split_part(name, '/', 1) = (select auth.uid())::text);

create policy "Uploaders can delete their attachments"
on storage.objects for delete to authenticated
using (bucket_id = 'messages');

commit;
