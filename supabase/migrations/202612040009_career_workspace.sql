begin;

create table public.career_events (
  id uuid primary key default gen_random_uuid(),
  nurse_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  category text not null check (category in ('cpd','education','deadline','professional','credential','personal')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  location text not null default '' check (length(location) <= 160),
  meeting_url text check (length(meeting_url) <= 1000 and meeting_url ~ '^https://[^[:space:]]+$'),
  description text not null default '' check (length(description) <= 2000),
  reminder_minutes integer check (reminder_minutes in (15, 60, 1440, 10080)),
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  cpd_units numeric(6,2) check (cpd_units is null or (cpd_units between 0 and 999.99 and category = 'cpd' and status = 'completed')),
  created_at timestamptz not null default now()
);
create index career_events_nurse_start on public.career_events(nurse_id, starts_at);
alter table public.career_events enable row level security;
revoke all on public.career_events from public, anon, authenticated;
grant select, delete on public.career_events to authenticated;
grant insert (title, category, starts_at, ends_at, location, meeting_url, description, reminder_minutes, status, cpd_units),
  update (title, category, starts_at, ends_at, location, meeting_url, description, reminder_minutes, status, cpd_units)
  on public.career_events to authenticated;
create policy career_events_own on public.career_events to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
with check (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');

create table public.career_activity (
  id uuid primary key default gen_random_uuid(),
  nurse_id uuid not null references public.members(id) on delete cascade,
  kind text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index career_activity_nurse_date on public.career_activity(nurse_id, created_at desc);
alter table public.career_activity enable row level security;
revoke all on public.career_activity from public, anon, authenticated;
grant select on public.career_activity to authenticated;
create policy career_activity_own on public.career_activity for select to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');

insert into public.career_activity (nurse_id, kind, detail, created_at)
select application.nurse_id, 'application', job.title, application.created_at
from public.applications application join public.jobs job on job.id = application.job_id
union all
select nurse_id, 'external_application', title, created_at
from public.external_job_applications;

alter table public.notifications alter column application_id drop not null,
  add column category text not null default 'application',
  add column dismissed boolean not null default false,
  add column reminder_key text unique;
grant update (dismissed) on public.notifications to authenticated;

alter table public.applications
  add column interview_response text check (interview_response in ('accepted', 'declined', 'reschedule')),
  add column interview_reply text check (length(interview_reply) <= 1000);

create function nursync_private.reset_interview_response() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.interview_at, new.interview_message, new.status) is distinct from (old.interview_at, old.interview_message, old.status) then
    new.interview_response := null;
    new.interview_reply := null;
  end if;
  return new;
end;
$$;
create trigger reset_interview_response before update on public.applications for each row
execute function nursync_private.reset_interview_response();

create function public.respond_to_interview(application uuid, response text, reply text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nursync_private.viewer_role() is distinct from 'nurse' or response is null
    or response not in ('accepted', 'declined', 'reschedule') then raise exception 'Interview unavailable.'; end if;
  if response = 'reschedule' and coalesce(length(trim(reply)), 0) not between 1 and 1000 then
    raise exception 'Provide a note for the employer, up to 1000 characters.';
  end if;
  update public.applications
  set interview_response = response, interview_reply = case when response = 'reschedule' then trim(reply) end
  where id = application and nurse_id = auth.uid() and status = 'interview' and interview_at > now();
  if not found then raise exception 'Interview unavailable.'; end if;
end;
$$;
revoke all on function public.respond_to_interview(uuid, text, text) from public, anon;
grant execute on function public.respond_to_interview(uuid, text, text) to authenticated;

create function nursync_private.record_career_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; activity_kind text; activity_detail text := '';
begin
  case tg_table_name
    when 'profiles' then
      if new is not distinct from old then return new; end if;
      owner_id := new.id; activity_kind := 'profile';
    when 'cvs' then
      owner_id := new.id;
      if new.revision <> old.revision then activity_kind := 'cv';
      elsif new.visible and not old.visible or new.card_id is distinct from old.card_id and new.card_id is not null then
        activity_kind := 'shared_cv';
      end if;
    when 'saved_jobs' then
      owner_id := new.nurse_id; activity_kind := 'saved_job';
      select title into activity_detail from public.jobs where id = new.job_id;
    when 'saved_cpd' then
      owner_id := new.nurse_id; activity_kind := 'saved_cpd';
      select title into activity_detail from public.cpd_listings where id = new.cpd_id;
    when 'external_job_applications' then
      owner_id := new.nurse_id; activity_kind := 'external_application'; activity_detail := new.title;
    when 'applications' then
      owner_id := new.nurse_id;
      select title into activity_detail from public.jobs where id = new.job_id;
      if tg_op = 'INSERT' then
        activity_kind := 'application';
        if exists (select 1 from public.members where id = owner_id and notify_applications) then
          insert into public.notifications (nurse_id, application_id, message)
          values (owner_id, new.id, 'Application submitted for ' || activity_detail);
        end if;
      elsif new.interview_at is not null and new.interview_at is distinct from old.interview_at then
        activity_kind := 'interview';
      elsif new.status is distinct from old.status then
        activity_kind := 'application_status'; activity_detail := activity_detail || ' · ' || initcap(new.status);
      elsif new.interview_response is distinct from old.interview_response then
        activity_kind := 'interview_response'; activity_detail := activity_detail || ' · ' || initcap(new.interview_response);
      end if;
    when 'career_events' then
      owner_id := new.nurse_id; activity_detail := new.title;
      if tg_op = 'INSERT' then
        activity_kind := case when new.category = 'cpd' and new.status = 'completed' then 'cpd_completed' else 'calendar' end;
      elsif new.category = 'cpd' and new.status = 'completed' and old.status <> 'completed' then activity_kind := 'cpd_completed';
      end if;
  end case;
  if activity_kind is not null and exists (select 1 from public.members where id = owner_id and role = 'nurse') then
    insert into public.career_activity (nurse_id, kind, detail)
      values (owner_id, activity_kind, coalesce(activity_detail, ''));
  end if;
  return new;
end;
$$;
revoke all on function nursync_private.record_career_activity() from public;

create trigger career_profile_activity after update on public.profiles for each row execute function nursync_private.record_career_activity();
create trigger career_cv_activity after update on public.cvs for each row execute function nursync_private.record_career_activity();
create trigger career_saved_job_activity after insert on public.saved_jobs for each row execute function nursync_private.record_career_activity();
create trigger career_saved_cpd_activity after insert on public.saved_cpd for each row execute function nursync_private.record_career_activity();
create trigger career_external_activity after insert on public.external_job_applications for each row execute function nursync_private.record_career_activity();
create trigger career_application_activity after insert or update on public.applications for each row execute function nursync_private.record_career_activity();
create trigger career_calendar_activity after insert or update on public.career_events for each row execute function nursync_private.record_career_activity();

create function public.sync_career_reminders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then return; end if;
  insert into public.notifications (nurse_id, message, category, reminder_key)
  select nurse_id, 'Upcoming: ' || title, 'calendar', id::text || '/' || extract(epoch from starts_at)::text
  from public.career_events
  where nurse_id = auth.uid() and status = 'scheduled' and starts_at > now()
    and reminder_minutes is not null and starts_at - make_interval(mins => reminder_minutes) <= now()
  on conflict (reminder_key) do nothing;
end;
$$;
revoke all on function public.sync_career_reminders() from public, anon;
grant execute on function public.sync_career_reminders() to authenticated;

alter publication supabase_realtime add table public.career_events, public.career_activity;
commit;
