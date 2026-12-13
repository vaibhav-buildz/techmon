begin;

alter table public.notifications add column if not exists job_id uuid references public.job_listings(id) on delete cascade;

create policy "Users create notifications as themselves"
on public.notifications as restrictive for insert to authenticated
with check (actor_id = (select auth.uid()) and recipient_id is not null
  and type in ('like', 'comment', 'follow', 'login_alert')
  and (type <> 'login_alert' or recipient_id = (select auth.uid())));

create function techmon_private.notify_job_poster()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, actor_id, job_id, type, message)
  select job.posted_by, new.applicant_id, job.id, 'job_application', 'You received a new job application.'
  from public.job_listings as job
  where job.id = new.job_id and job.posted_by <> new.applicant_id;
  return new;
end
$$;

revoke execute on function techmon_private.notify_job_poster() from public, anon, authenticated;

create trigger notify_job_poster after insert on public.job_applications
for each row execute function techmon_private.notify_job_poster();

commit;
