create index if not exists idx_highlight_stories_story_id on public.highlight_stories (story_id);

-- A public highlight preserves the author's own stories after they leave the story feed.
create policy "Published highlights expose their author's stories"
on public.stories for select to anon, authenticated
using (
  exists (
    select 1
    from public.highlight_stories as link
    join public.highlights as highlight on highlight.id = link.highlight_id
    where link.story_id = stories.id
      and highlight.user_id = stories.user_id
  )
);
