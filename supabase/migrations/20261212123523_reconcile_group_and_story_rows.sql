begin;

alter table public.group_members
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists created_at timestamptz default now();

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'story_views' and column_name = 'user_id')
    and not exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'story_views' and column_name = 'viewer_id') then
    alter table public.story_views rename column user_id to viewer_id;
  end if;
end
$$;

commit;
