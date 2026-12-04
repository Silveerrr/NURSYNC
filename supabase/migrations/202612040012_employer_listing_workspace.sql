begin;

alter table public.jobs drop constraint jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('pending','published','declined','closed','paused','archived'));
alter table public.jobs
  add column listing_details jsonb not null default '{}' check (jsonb_typeof(listing_details) = 'object' and octet_length(listing_details::text) <= 32000),
  add column openings integer not null default 1 check (openings between 1 and 1000),
  add column publish_at timestamptz,
  add column published_at timestamptz,
  add column application_opens date,
  add column application_deadline date,
  add column signed_in_views integer not null default 0,
  add constraint job_application_dates check (application_deadline >= application_opens);

create table public.job_listing_drafts (
  id uuid primary key,
  employer_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  target_job uuid references public.jobs(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 300000),
  updated_at timestamptz not null default now()
);
alter table public.job_listing_drafts enable row level security;
revoke all on public.job_listing_drafts from public, anon, authenticated;
grant select, delete on public.job_listing_drafts to authenticated;
grant insert (id, target_job, data), update (id, target_job, data) on public.job_listing_drafts to authenticated;
create policy employer_listing_drafts on public.job_listing_drafts to authenticated
using (employer_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'employer')
with check (employer_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'employer'
  and (target_job is null or nursync_private.own_job(target_job)));

create table public.job_listing_compensation (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  minimum_salary numeric(11,2) check (minimum_salary >= 0),
  maximum_salary numeric(11,2) check (maximum_salary >= 0),
  check (maximum_salary >= minimum_salary)
);
alter table public.job_listing_compensation enable row level security;
revoke all on public.job_listing_compensation from public, anon, authenticated;
grant select on public.job_listing_compensation to authenticated;
create policy employer_listing_compensation on public.job_listing_compensation for select to authenticated
using (nursync_private.own_job(job_id));

create function nursync_private.touch_listing_draft() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger touch_listing_draft before update on public.job_listing_drafts
for each row execute function nursync_private.touch_listing_draft();

create function nursync_private.set_job_publication() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'pending' and new.status = 'published' then
    new.published_at := greatest(now(), new.publish_at);
  end if;
  return new;
end;
$$;
create trigger set_job_publication before update of status on public.jobs
for each row execute function nursync_private.set_job_publication();

alter policy jobs_read on public.jobs using (
  (status = 'published' and nursync_private.verified_employer(employer_id, company)
    and (publish_at is null or publish_at <= now())
    and (application_deadline is null or application_deadline >= (now() at time zone 'Asia/Manila')::date))
  or (select nursync_private.viewer_role()) = 'admin'
  or (employer_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'employer')
  or ((select nursync_private.viewer_role()) = 'nurse' and nursync_private.has_applied(id))
);

create or replace function nursync_private.job_available(job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jobs j where j.id = job and j.status = 'published'
    and nursync_private.verified_employer(j.employer_id, j.company)
    and (j.publish_at is null or j.publish_at <= now())
    and (j.application_opens is null or j.application_opens <= (now() at time zone 'Asia/Manila')::date)
    and (j.application_deadline is null or j.application_deadline >= (now() at time zone 'Asia/Manila')::date));
$$;

create function public.submit_job_listing(draft_id uuid, listing jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare draft public.job_listing_drafts%rowtype; incoming public.jobs%rowtype; organization text; saved_id uuid;
begin
  select verified_organization into organization from public.members where id = auth.uid();
  if organization is null or not nursync_private.verified_employer(auth.uid(), organization) then
    raise exception 'A verified employer account is required.';
  end if;
  select * into draft from public.job_listing_drafts where id = draft_id and employer_id = auth.uid() for update;
  if not found then raise exception 'Save your draft before submitting it for review.'; end if;
  incoming := jsonb_populate_record(null::public.jobs, listing);
  if incoming.listing_details ? 'questions' then
    if jsonb_typeof(incoming.listing_details->'questions') <> 'array'
      or jsonb_array_length(incoming.listing_details->'questions') > 3 then
      raise exception 'Add at most three screening questions.';
    end if;
    if exists (select 1 from jsonb_array_elements(incoming.listing_details->'questions') q
      where coalesce(length(trim(q->>'text')),0) not between 1 and 300
        or coalesce(q->>'type','') not in ('short','long','yes_no','choice','pdf')
        or coalesce(jsonb_typeof(q->'required'),'') <> 'boolean'
        or coalesce(jsonb_typeof(q->'options'),'') <> 'array'
        or (q->>'type' = 'choice' and (jsonb_array_length(q->'options') not between 2 and 12
          or exists (select 1 from jsonb_array_elements_text(q->'options') as opt where length(opt) not between 1 and 150)))) then
      raise exception 'Check the screening questions and answer choices.';
    end if;
  end if;
  if incoming.application_deadline < (now() at time zone 'Asia/Manila')::date
    or (incoming.publish_at at time zone 'Asia/Manila')::date > incoming.application_deadline then
    raise exception 'The application deadline must be on or after publication.';
  end if;
  if incoming.listing_details->>'pay_visibility' = 'confidential' then
    incoming.salary := 'Confidential';
    incoming.listing_details := incoming.listing_details - array['minimum_salary','maximum_salary'];
  end if;
  if draft.target_job is null then
    insert into public.jobs (id, employer_id, company, title, location, market, work_type, description,
      qualifications, skills, min_years, salary, contact_name, contact_email, contact_phone, contact_url, listing_photo,
      openings, publish_at, application_opens, application_deadline, listing_details)
    values (draft.id, auth.uid(), organization, incoming.title, incoming.location, incoming.market, incoming.work_type,
      incoming.description, incoming.qualifications, incoming.skills, incoming.min_years, incoming.salary,
      incoming.contact_name, incoming.contact_email, incoming.contact_phone, incoming.contact_url, incoming.listing_photo,
      incoming.openings, incoming.publish_at, incoming.application_opens, incoming.application_deadline, incoming.listing_details)
    returning id into saved_id;
  else
    update public.jobs set title = incoming.title, location = incoming.location, market = incoming.market,
      work_type = incoming.work_type, description = incoming.description, qualifications = incoming.qualifications,
      skills = incoming.skills, min_years = incoming.min_years, salary = incoming.salary,
      contact_name = incoming.contact_name, contact_email = incoming.contact_email, contact_phone = incoming.contact_phone,
      contact_url = incoming.contact_url, listing_photo = incoming.listing_photo, openings = incoming.openings, publish_at = incoming.publish_at,
      application_opens = incoming.application_opens, application_deadline = incoming.application_deadline,
      listing_details = incoming.listing_details, review_note = '', status = 'pending'
    where id = draft.target_job and employer_id = auth.uid() and company = organization and status <> 'archived'
    returning id into saved_id;
    if not found then raise exception 'This listing is unavailable for editing.'; end if;
  end if;
  if incoming.listing_details->>'pay_visibility' = 'confidential' then
    insert into public.job_listing_compensation (job_id, minimum_salary, maximum_salary)
    values (saved_id, nullif(draft.data->>'minimum_salary','')::numeric, nullif(draft.data->>'maximum_salary','')::numeric)
    on conflict (job_id) do update set minimum_salary = excluded.minimum_salary, maximum_salary = excluded.maximum_salary;
  else
    delete from public.job_listing_compensation where job_id = saved_id;
  end if;
  delete from public.job_listing_drafts where id = draft_id;
  return saved_id;
end;
$$;

create function public.manage_job_listing(job_id uuid, operation text) returns void
language plpgsql security definer set search_path = '' as $$
declare previous text;
begin
  if not nursync_private.own_job(job_id) then raise exception 'This listing is unavailable.'; end if;
  select status into previous from public.jobs where id = job_id for update;
  if operation = 'delete' and previous in ('pending','declined','closed','archived') then
    delete from public.jobs where id = job_id and not exists (select 1 from public.applications a where a.job_id = jobs.id);
    if not found then raise exception 'Listings with applications can be archived.'; end if;
    return;
  end if;
  update public.jobs set status = case operation when 'pause' then 'paused' when 'resume' then 'published'
    when 'close' then 'closed' when 'archive' then 'archived' end
  where id = job_id and (
    (operation = 'pause' and previous = 'published') or (operation = 'resume' and previous = 'paused'
      and (application_deadline is null or application_deadline >= (now() at time zone 'Asia/Manila')::date))
    or (operation = 'close' and previous in ('pending','published','paused'))
    or (operation = 'archive' and previous in ('closed','declined'))
  );
  if not found then raise exception 'This listing action is unavailable.'; end if;
end;
$$;

revoke all on function public.submit_job_listing(uuid,jsonb), public.manage_job_listing(uuid,text) from public, anon;
grant execute on function public.submit_job_listing(uuid,jsonb), public.manage_job_listing(uuid,text) to authenticated;

create function public.extend_job_deadline(job_id uuid, new_deadline date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nursync_private.own_job(job_id) then raise exception 'This listing is unavailable.'; end if;
  update public.jobs set application_deadline = new_deadline
  where id = job_id and status in ('published','paused')
    and new_deadline >= (now() at time zone 'Asia/Manila')::date
    and (application_deadline is null or new_deadline > application_deadline)
    and (application_opens is null or new_deadline >= application_opens)
    and (publish_at is null or new_deadline >= (publish_at at time zone 'Asia/Manila')::date);
  if not found then raise exception 'Choose a later deadline that falls on or after publication and opening.'; end if;
end;
$$;
revoke all on function public.extend_job_deadline(uuid,date) from public, anon;
grant execute on function public.extend_job_deadline(uuid,date) to authenticated;

-- Protect the existing application entry point, including older clients.
create function nursync_private.enforce_job_application_window() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not nursync_private.job_available(new.job_id) then raise exception 'This job is no longer accepting applications.'; end if;
  if exists (select 1 from public.jobs where id = new.job_id and listing_details->>'require_cv' = 'true') and new.cv is null then
    raise exception 'Attach your saved NURSYNC CV to apply for this vacancy.';
  end if;
  if exists (select 1 from public.jobs where id = new.job_id and listing_details->>'require_cover_letter' = 'true')
     and nullif(trim(new.note), '') is null then raise exception 'Include a cover letter with your application.'; end if;
  return new;
end;
$$;
create trigger enforce_job_application_window before insert on public.applications
for each row execute function nursync_private.enforce_job_application_window();

alter table public.applications add column screening_answers jsonb not null default '[]'
  check (jsonb_typeof(screening_answers) = 'array' and octet_length(screening_answers::text) <= 800000),
  add column skill_match jsonb;

create function public.submit_application(job uuid, cover_note text, attach_cv boolean, screening jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid; applicant_name text; applicant_email text; document jsonb; vacancy public.jobs%rowtype;
  question jsonb; answer text; answer_index integer := 0; responses jsonb := '[]';
  profile_data jsonb; career_years numeric := 0; matched jsonb; missing jsonb; experience_met boolean; match_data jsonb;
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  select * into vacancy from public.jobs where id = job and status = 'published' for share;
  if not found or not nursync_private.job_available(job) then raise exception 'This job is no longer accepting applications.'; end if;
  if jsonb_typeof(screening) is distinct from 'object' or octet_length(screening::text) > 800000 then
    raise exception 'The screening answers are invalid or too large.';
  end if;
  for question in select value from jsonb_array_elements(coalesce(vacancy.listing_details->'questions','[]'::jsonb)) loop
    answer := nullif(trim(screening->>answer_index::text), '');
    answer_index := answer_index + 1;
    if answer is null then
      if question->>'required' = 'true' then raise exception 'Answer all required screening questions.'; end if;
      continue;
    end if;
    if (case question->>'type' when 'short' then length(answer) > 300
      when 'long' then length(answer) > 2000
      when 'yes_no' then answer not in ('Yes','No')
      when 'choice' then not (question->'options' ? answer)
      when 'pdf' then length(answer) > 262172 or answer !~ '^data:application/pdf;base64,JVBERi0[A-Za-z0-9+/=]+$'
      else true end) then raise exception 'A screening answer is invalid.'; end if;
    responses := responses || jsonb_build_object('question', question->>'text', 'type', question->>'type', 'value', answer);
  end loop;
  select p.name, u.email, p.data into applicant_name, applicant_email, profile_data
  from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid();
  if nullif(trim(applicant_name), '') is null then raise exception 'Add your name to your profile before applying.'; end if;
  if profile_data->>'years' ~ '^[0-9]{1,2}(\.[0-9]{1,3})?$' then career_years := (profile_data->>'years')::numeric; end if;
  select coalesce(jsonb_agg(skill) filter (where met),'[]'), coalesce(jsonb_agg(skill) filter (where not met),'[]')
  into matched, missing
  from (select distinct lower(trim(skill)) as skill, exists (
    select 1 from regexp_split_to_table(coalesce(profile_data->>'skills',''), '[,;\n]') saved
    where lower(trim(saved)) = lower(trim(listed.skill))
  ) as met from unnest(vacancy.skills) listed(skill) where nullif(trim(skill),'') is not null) criteria;
  experience_met := case when vacancy.min_years > 0 then career_years >= vacancy.min_years end;
  match_data := jsonb_build_object('matched',matched,'missing',missing,'experience_met',experience_met,
    'met',jsonb_array_length(matched) + case when experience_met then 1 else 0 end,
    'total',jsonb_array_length(matched) + jsonb_array_length(missing) + case when experience_met is null then 0 else 1 end);
  if attach_cv then
    select jsonb_build_object('data', nursync_private.cv_fields(c.data, false), 'template', c.template) into document
    from public.cvs c where c.id = auth.uid() and nullif(trim(c.data->>'name'), '') is not null;
    if document is null then raise exception 'Save your CV before attaching it.'; end if;
  end if;
  insert into public.applications (job_id,nurse_id,candidate,candidate_email,note,cv,screening_answers,skill_match)
  values (job,auth.uid(),applicant_name,applicant_email,trim(coalesce(cover_note,'')),document,responses,match_data)
  on conflict (job_id,nurse_id) do nothing returning id into result;
  if result is null then raise exception 'An application already exists for this job.'; end if;
  return result;
end;
$$;
revoke all on function public.submit_application(uuid,text,boolean,jsonb) from public, anon;
grant execute on function public.submit_application(uuid,text,boolean,jsonb) to authenticated;

create or replace function public.submit_application(job uuid, cover_note text, attach_cv boolean) returns uuid
language sql security invoker set search_path = '' as $$
  select public.submit_application(job, cover_note, attach_cv, '{}'::jsonb);
$$;

create table public.employer_application_alerts (
  application_id uuid primary key references public.applications(id) on delete cascade,
  employer_id uuid not null references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  title text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.employer_application_alerts enable row level security;
revoke all on public.employer_application_alerts from public, anon, authenticated;
grant select on public.employer_application_alerts to authenticated;
grant update (read) on public.employer_application_alerts to authenticated;
create policy employer_application_alerts_own on public.employer_application_alerts to authenticated
using (employer_id = (select auth.uid()) and nursync_private.own_job(job_id))
with check (employer_id = (select auth.uid()) and nursync_private.own_job(job_id));
create index employer_alerts_employer_date on public.employer_application_alerts(employer_id, created_at desc);

create function nursync_private.alert_employer_application() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.employer_application_alerts (application_id, employer_id, job_id, title)
  select new.id, employer_id, id, title from public.jobs where id = new.job_id;
  return new;
end;
$$;
create trigger alert_employer_application after insert on public.applications
for each row execute function nursync_private.alert_employer_application();
alter publication supabase_realtime add table public.employer_application_alerts;

create table nursync_private.job_viewers (
  job_id uuid references public.jobs(id) on delete cascade,
  viewer_id uuid references public.members(id) on delete cascade,
  primary key (job_id, viewer_id)
);
revoke all on nursync_private.job_viewers from public, anon, authenticated;
create function public.record_job_view(job uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nursync_private.viewer_role() is distinct from 'nurse' or not nursync_private.job_available(job) then return; end if;
  insert into nursync_private.job_viewers (job_id, viewer_id) values (job, auth.uid()) on conflict do nothing;
  if found then update public.jobs set signed_in_views = signed_in_views + 1 where id = job; end if;
end;
$$;
revoke all on function public.record_job_view(uuid) from public, anon;
grant execute on function public.record_job_view(uuid) to authenticated;

commit;
