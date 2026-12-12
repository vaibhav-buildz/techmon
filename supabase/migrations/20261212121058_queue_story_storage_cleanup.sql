begin;

create table public.story_media_cleanup (
  object_name text primary key,
  lease_until timestamptz,
  completed_at timestamptz
);

alter table public.story_media_cleanup enable row level security;
revoke all on public.story_media_cleanup from public, anon, authenticated;
grant select, insert, update on public.story_media_cleanup to service_role;

drop function if exists public.cleanup_expired_stories();

create function public.claim_story_cleanup(public_url_prefix text)
returns table (object_name text, lease_until timestamptz)
language plpgsql
set search_path = ''
as $$
begin
  with expired as (
    select story.id
    from public.stories as story
    where story.expires_at < now()
      and not exists (select 1 from public.highlight_stories where story_id = story.id)
    order by story.expires_at, story.id
    limit 64
    for update skip locked
  ), removed as (
    delete from public.stories as story
    using expired
    where story.id = expired.id
    returning story.user_id, story.media_url
  )
  insert into public.story_media_cleanup (object_name)
  select distinct object.name
  from removed
  join storage.objects as object
    on object.bucket_id = 'stories'
    and object.owner_id = removed.user_id::text
    and removed.media_url = public_url_prefix || object.name
  where not exists (select 1 from public.stories as remaining where remaining.media_url = removed.media_url
    and remaining.expires_at >= now())
    and not exists (
      select 1 from public.highlight_stories as highlight
      join public.stories as story on story.id = highlight.story_id
      where story.media_url = removed.media_url
    )
  on conflict do nothing;

  return query
  with available as (
    select queue.object_name
    from public.story_media_cleanup as queue
    where queue.completed_at is null and (queue.lease_until is null or queue.lease_until <= now())
    order by queue.object_name
    limit 64
    for update skip locked
  )
  update public.story_media_cleanup as queue
  set lease_until = now() + interval '5 minutes'
  from available
  where queue.object_name = available.object_name
  returning queue.object_name, queue.lease_until;
end;
$$;

revoke execute on function public.claim_story_cleanup(text) from public, anon, authenticated;
grant execute on function public.claim_story_cleanup(text) to service_role;

commit;
