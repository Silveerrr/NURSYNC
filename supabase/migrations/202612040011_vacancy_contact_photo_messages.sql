begin;

alter table public.jobs
  add column contact_name text not null default '' check (length(contact_name) <= 150),
  add column contact_email text not null default '' check (
    length(contact_email) <= 254 and (contact_email = '' or contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  ),
  add column contact_phone text not null default '' check (
    contact_phone = '' or (contact_phone ~ '^[+0-9(). -]{3,60}$' and contact_phone ~ '[0-9]')
  ),
  add column contact_url text not null default '' check (
    length(contact_url) <= 500 and (contact_url = '' or contact_url ~ '^https://[^[:space:]]+$')
  ),
  add column listing_photo text check (
    length(listing_photo) <= 240000 and listing_photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'
  );
grant insert (contact_name, contact_email, contact_phone, contact_url, listing_photo) on public.jobs to authenticated;

alter table public.applications
  add column decision_message text check (length(decision_message) <= 2000);
alter table public.notifications
  add column detail text check (length(detail) <= 2000);

create function public.change_application(application uuid, next_status text, meeting_at timestamptz, meeting_message text, decision_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_app public.applications%rowtype;
  vacancy public.jobs%rowtype;
  applicant_message text := nullif(trim(decision_message), '');
begin
  select * into current_app from public.applications where id = application for update;
  if not found then raise exception 'Application unavailable.'; end if;
  select * into vacancy from public.jobs where id = current_app.job_id;
  if nursync_private.viewer_role() = 'nurse' and current_app.nurse_id = auth.uid() and next_status = 'withdrawn'
    and current_app.status in ('submitted','reviewing','shortlisted','interview') then
    update public.applications set status = 'withdrawn' where id = application;
    return;
  end if;
  if vacancy.employer_id is distinct from auth.uid() or not nursync_private.verified_employer(auth.uid(), vacancy.company) then
    raise exception 'Application unavailable.';
  end if;
  if not coalesce(case current_app.status
    when 'submitted' then next_status in ('reviewing','shortlisted','interview','declined')
    when 'reviewing' then next_status in ('shortlisted','interview','declined')
    when 'shortlisted' then next_status in ('interview','hired','declined')
    when 'interview' then next_status in ('interview','hired','declined')
    else false end, false) then raise exception 'That application status change is unavailable.'; end if;
  if next_status = 'interview' and (meeting_at is null or meeting_at <= now() or nullif(trim(meeting_message), '') is null) then
    raise exception 'Provide a future interview time and instructions.';
  end if;
  if length(applicant_message) > 2000 then raise exception 'The decision message must be 2000 characters or fewer.'; end if;
  update public.applications set status = next_status,
    interview_at = case when next_status = 'interview' then meeting_at end,
    interview_message = case when next_status = 'interview' then trim(meeting_message) end,
    decision_message = applicant_message
  where id = application;
  if next_status = 'interview' or exists (select 1 from public.members where id = current_app.nurse_id and notify_applications) then
    insert into public.notifications (nurse_id, application_id, message, detail)
    values (current_app.nurse_id, application,
      case next_status when 'interview' then 'Interview invitation for ' || vacancy.title
      else 'Your application for ' || vacancy.title || ' is now ' || next_status end, applicant_message);
  end if;
end;
$$;
revoke all on function public.change_application(uuid, text, timestamptz, text, text) from public, anon;
grant execute on function public.change_application(uuid, text, timestamptz, text, text) to authenticated;

create or replace function public.change_application(application uuid, next_status text, meeting_at timestamptz, meeting_message text) returns void
language sql security invoker set search_path = '' as $$
  select public.change_application(application, next_status, meeting_at, meeting_message, null::text);
$$;

commit;
