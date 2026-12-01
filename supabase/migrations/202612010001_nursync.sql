begin;

create schema if not exists nursync_private;
revoke all on schema nursync_private from public;
grant usage on schema nursync_private to anon, authenticated;

create table public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('nurse', 'employer', 'admin')),
  employer_status text not null default 'pending' check (employer_status in ('pending', 'verified', 'declined')),
  verified_organization text,
  suspended boolean not null default false,
  notify_applications boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references public.members(id) on delete cascade,
  name text not null default '' check (length(name) <= 150),
  photo text check (photo is null or (length(photo) <= 240000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 25000)
);

create table public.cvs (
  id uuid primary key references public.members(id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 36000),
  template text not null default 'clinical' check (template in ('clinical', 'classic', 'modern')),
  share_id uuid unique not null default gen_random_uuid(),
  card_id uuid unique,
  visible boolean not null default false,
  share_contacts boolean not null default false,
  revision integer not null default 0
);

create function nursync_private.bump_cv_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.data, new.template) is distinct from (old.data, old.template) then
    new.revision := old.revision + 1;
  end if;
  return new;
end;
$$;
create trigger nursync_cv_revision before update on public.cvs
for each row execute function nursync_private.bump_cv_revision();

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  company text not null check (length(trim(company)) between 1 and 160),
  title text not null check (length(trim(title)) between 1 and 160),
  location text not null check (length(trim(location)) between 1 and 160),
  market text not null check (market in ('Philippines', 'International')),
  work_type text not null check (work_type in ('Full-time', 'Part-time', 'Contract')),
  description text not null check (length(trim(description)) between 1 and 8000),
  qualifications text not null check (length(trim(qualifications)) between 1 and 5000),
  skills text[] not null default '{}' check (cardinality(skills) <= 25 and octet_length(skills::text) <= 1500),
  min_years smallint not null default 0 check (min_years between 0 and 80),
  salary text not null default '' check (length(salary) <= 150),
  status text not null default 'pending' check (status in ('pending', 'published', 'declined', 'closed')),
  review_note text not null default '' check (length(review_note) <= 2000),
  created_at timestamptz not null default now()
);
create index jobs_employer_idx on public.jobs (employer_id, created_at desc);

create table public.saved_jobs (
  nurse_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  primary key (nurse_id, job_id)
);
create index saved_jobs_job_idx on public.saved_jobs (job_id);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  nurse_id uuid not null references public.members(id) on delete cascade,
  candidate text not null,
  candidate_email text not null,
  note text not null default '' check (length(note) <= 4000),
  cv jsonb,
  status text not null default 'submitted' check (status in ('submitted', 'reviewing', 'shortlisted', 'interview', 'hired', 'declined', 'withdrawn')),
  interview_at timestamptz,
  interview_message text check (length(interview_message) <= 2000),
  created_at timestamptz not null default now(),
  unique (job_id, nurse_id)
);
create index applications_nurse_idx on public.applications (nurse_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  nurse_id uuid not null references public.members(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_nurse_idx on public.notifications (nurse_id, created_at desc);
create index notifications_app_idx on public.notifications (application_id);

create table public.cpd_listings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 200),
  provider text not null check (length(trim(provider)) between 1 and 200),
  mode text not null check (mode in ('Online', 'In person', 'Hybrid')),
  kind text not null check (kind in ('Seminar', 'Webinar', 'Training')),
  units numeric(5,2) check (units >= 0),
  accreditation text not null default '' check (length(accreditation) <= 300),
  start_date date not null,
  fee text not null check (length(trim(fee)) between 1 and 100),
  registration_url text not null check (registration_url ~ '^https://[^[:space:]]+$' and length(registration_url) <= 1000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  check (not published or (units is not null and length(trim(accreditation)) > 0))
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id) on delete cascade,
  email text not null check (length(email) between 3 and 254),
  category text not null check (category in ('Account help', 'Website or NFC help', 'Employer or recruitment', 'Referral request', 'Report a problem', 'Privacy', 'Other')),
  subject text not null check (length(trim(subject)) between 3 and 160),
  message text not null check (length(trim(message)) between 10 and 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  reply text not null default '' check (length(reply) <= 4000),
  created_at timestamptz not null default now()
);
create index tickets_member_idx on public.tickets (member_id, created_at desc);
create index tickets_email_idx on public.tickets (email, created_at desc);

create function nursync_private.register_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare chosen_role text := case when new.raw_user_meta_data->>'role' = 'employer' then 'employer' else 'nurse' end;
begin
  insert into public.members (id, role) values (new.id, chosen_role);
  insert into public.profiles (id, name) values (new.id, left(trim(coalesce(new.raw_user_meta_data->>'name', '')), 150));
  if chosen_role = 'nurse' then
    insert into public.cvs (id) values (new.id);
  end if;
  return new;
end;
$$;
create trigger nursync_register after insert on auth.users
for each row execute function nursync_private.register_member();

create function nursync_private.viewer_role() returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m join auth.users u on u.id = m.id
  where m.id = (select auth.uid()) and not m.suspended and u.email_confirmed_at is not null;
$$;

create function nursync_private.verified_employer(employer uuid, organization text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join auth.users u on u.id = m.id
    where m.id = employer and m.role = 'employer' and m.employer_status = 'verified'
      and not m.suspended and u.email_confirmed_at is not null
      and (organization is null or m.verified_organization = organization)
  );
$$;

create function nursync_private.job_available(job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jobs j where j.id = job and j.status = 'published'
    and nursync_private.verified_employer(j.employer_id, j.company));
$$;

create function nursync_private.has_applied(job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.applications a where a.job_id = job and a.nurse_id = (select auth.uid()));
$$;

create function nursync_private.own_job(job uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.jobs j where j.id = job and j.employer_id = (select auth.uid())
    and nursync_private.verified_employer(j.employer_id, j.company));
$$;

do $$
declare relation text;
begin
  foreach relation in array array['members','profiles','cvs','jobs','saved_jobs','applications','notifications','cpd_listings','tickets'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated', relation);
  end loop;
end;
$$;

grant select on public.jobs, public.cpd_listings to anon, authenticated;
grant select on public.members, public.profiles, public.cvs, public.saved_jobs, public.applications, public.notifications, public.tickets to authenticated;
grant update (notify_applications) on public.members to authenticated;
grant update (name, photo, data) on public.profiles to authenticated;
grant update (data, template) on public.cvs to authenticated;
grant insert (company, title, location, market, work_type, description, qualifications, skills, min_years, salary) on public.jobs to authenticated;
grant insert (job_id), delete on public.saved_jobs to authenticated;
grant update (read) on public.notifications to authenticated;
grant insert (title,provider,mode,kind,units,accreditation,start_date,fee,registration_url,published),
  update (title,provider,mode,kind,units,accreditation,start_date,fee,registration_url,published), delete on public.cpd_listings to authenticated;
grant update (status, reply) on public.tickets to authenticated;

create policy members_read on public.members for select to authenticated
using (id = (select auth.uid()) or (select nursync_private.viewer_role()) = 'admin');
create policy members_preferences on public.members for update to authenticated
using (id = (select auth.uid()) and (select nursync_private.viewer_role()) is not null)
with check (id = (select auth.uid()));
create policy profiles_read on public.profiles for select to authenticated
using ((id = (select auth.uid()) and (select nursync_private.viewer_role()) is not null) or
  ((select nursync_private.viewer_role()) = 'admin' and exists (
    select 1 from public.members m where m.id = public.profiles.id and m.role = 'employer'
  )));
create policy profiles_edit on public.profiles for update to authenticated
using (id = (select auth.uid()) and (select nursync_private.viewer_role()) is not null)
with check (id = (select auth.uid()));
create policy cvs_read on public.cvs for select to authenticated
using (id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');
create policy cvs_edit on public.cvs for update to authenticated
using (id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
with check (id = (select auth.uid()) and (not visible or nullif(trim(data->>'name'), '') is not null));
create policy jobs_read on public.jobs for select to anon, authenticated
using ((status = 'published' and nursync_private.verified_employer(employer_id, company))
  or (select nursync_private.viewer_role()) = 'admin'
  or (employer_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'employer')
  or ((select nursync_private.viewer_role()) = 'nurse' and nursync_private.has_applied(id)));
create policy jobs_post on public.jobs for insert to authenticated
with check (employer_id = (select auth.uid()) and status = 'pending'
  and nursync_private.verified_employer(employer_id, company));
create policy saved_read on public.saved_jobs for select to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');
create policy saved_add on public.saved_jobs for insert to authenticated
with check (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse'
  and nursync_private.job_available(job_id));
create policy saved_remove on public.saved_jobs for delete to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');
create policy applications_read on public.applications for select to authenticated
using ((nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
  or nursync_private.own_job(job_id));
create policy notifications_own on public.notifications for select to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');
create policy notifications_mark on public.notifications for update to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
with check (nurse_id = (select auth.uid()));
create policy cpd_public on public.cpd_listings for select to anon, authenticated using (published);
create policy cpd_admin on public.cpd_listings for all to authenticated
using ((select nursync_private.viewer_role()) = 'admin')
with check ((select nursync_private.viewer_role()) = 'admin');
create policy tickets_read on public.tickets for select to authenticated
using ((member_id = (select auth.uid()) and (select nursync_private.viewer_role()) is not null)
  or (select nursync_private.viewer_role()) = 'admin');
create policy tickets_reply on public.tickets for update to authenticated
using ((select nursync_private.viewer_role()) = 'admin')
with check ((select nursync_private.viewer_role()) = 'admin');

create function nursync_private.cv_fields(d jsonb, contacts boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(d)
  where jsonb_typeof(value) = 'string' and (
    key in ('name','headline','location','summary','education','qualifications','experience','skills','certifications')
    or (contacts and key in ('email','phone'))
  );
$$;

create function public.read_shared_cv(token uuid, from_card boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', nursync_private.cv_fields(c.data, c.share_contacts), 'template', c.template)
  from public.cvs c join public.members m on m.id = c.id join auth.users u on u.id = c.id
  where c.visible and not m.suspended and m.role = 'nurse' and u.email_confirmed_at is not null
    and ((from_card and c.card_id = token) or (not from_card and c.share_id = token));
$$;

alter table public.cvs add constraint cv_document_fields check (nursync_private.cv_fields(data, true) = data);

create function public.set_cv_sharing(make_visible boolean, include_contacts boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  update public.cvs set visible = make_visible, share_contacts = include_contacts
    where id = auth.uid() and (not make_visible or nullif(trim(data->>'name'), '') is not null);
  if not found then raise exception 'Save your CV before sharing it.'; end if;
end;
$$;

create function public.set_nfc_card(action text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  if action = 'activate' then
    update public.cvs set card_id = coalesce(card_id, gen_random_uuid())
    where id = auth.uid() and visible returning card_id into result;
    if not found then raise exception 'Enable CV sharing before linking a card.'; end if;
  elsif action = 'revoke' then
    update public.cvs set card_id = null where id = auth.uid();
  else
    raise exception 'Invalid NFC card action.';
  end if;
  return result;
end;
$$;

create function public.submit_application(job uuid, cover_note text, attach_cv boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid; applicant_name text; applicant_email text; document jsonb; vacancy public.jobs%rowtype;
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  select * into vacancy from public.jobs where id = job and status = 'published' for share;
  if not found or not nursync_private.verified_employer(vacancy.employer_id, vacancy.company) then
    raise exception 'This job is no longer accepting applications.';
  end if;
  select p.name, u.email into applicant_name, applicant_email
    from public.profiles p join auth.users u on u.id = p.id where p.id = auth.uid();
  if nullif(trim(applicant_name), '') is null then raise exception 'Add your name to your profile before applying.'; end if;
  if attach_cv then
    select jsonb_build_object('data', nursync_private.cv_fields(c.data, false), 'template', c.template)
    into document from public.cvs c where c.id = auth.uid() and nullif(trim(c.data->>'name'), '') is not null;
    if document is null then raise exception 'Save your CV before attaching it.'; end if;
  end if;
  insert into public.applications (job_id, nurse_id, candidate, candidate_email, note, cv)
  values (job, auth.uid(), applicant_name, applicant_email, trim(coalesce(cover_note, '')), document)
  on conflict (job_id, nurse_id) do nothing returning id into result;
  if result is null then raise exception 'An application already exists for this job.'; end if;
  return result;
end;
$$;

create function public.change_application(application uuid, next_status text, meeting_at timestamptz, meeting_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare current_app public.applications%rowtype; vacancy public.jobs%rowtype;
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
  update public.applications set status = next_status,
    interview_at = case when next_status = 'interview' then meeting_at end,
    interview_message = case when next_status = 'interview' then trim(meeting_message) end
  where id = application;
  if next_status = 'interview' or exists (select 1 from public.members where id = current_app.nurse_id and notify_applications) then
    insert into public.notifications (nurse_id, application_id, message)
    values (current_app.nurse_id, application,
      case next_status when 'interview' then 'Interview invitation for ' || vacancy.title
      else 'Your application for ' || vacancy.title || ' is now ' || next_status end);
  end if;
end;
$$;

create function public.review_job(job uuid, decision text, note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if decision = 'closed' and nursync_private.viewer_role() = 'employer' then
    update public.jobs set status = 'closed' where id = job and employer_id = auth.uid() and status in ('pending','published');
  elsif nursync_private.viewer_role() = 'admin' and decision in ('published','declined','closed') then
    update public.jobs set status = decision, review_note = case when decision = 'published' then '' else trim(coalesce(note, '')) end where id = job
      and ((status = 'pending' and (decision = 'declined' or
        (decision = 'published' and nursync_private.verified_employer(employer_id, company))))
      or (status = 'published' and decision = 'closed'));
  else
    raise exception 'This vacancy action is unavailable.';
  end if;
  if not found then raise exception 'The vacancy status changed. Refresh and try again.'; end if;
end;
$$;

create function public.manage_member(member uuid, approval text, suspend boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare organization text;
begin
  if nursync_private.viewer_role() is distinct from 'admin' then raise exception 'Administrator access required.'; end if;
  if approval is not null and approval not in ('pending','verified','declined') then raise exception 'Invalid verification status.'; end if;
  if approval = 'verified' then
    select nullif(trim(p.data->>'organization'), '') into organization from public.profiles p where p.id = member;
    if organization is null or length(organization) > 160 then raise exception 'The employer must add a valid organization name.'; end if;
  end if;
  update public.members m set suspended = coalesce(suspend, m.suspended),
    employer_status = coalesce(approval, m.employer_status),
    verified_organization = case when approval is null then m.verified_organization else organization end
  where m.id = member and m.role <> 'admin' and (approval is null or (m.role = 'employer'
    and exists (select 1 from auth.users u where u.id = m.id and u.email_confirmed_at is not null)));
  if not found then raise exception 'This account is unavailable or its email is unverified.'; end if;
end;
$$;

create function public.open_ticket(contact_email text, topic text, title text, details text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare submitter uuid := auth.uid(); address text; result uuid;
begin
  if submitter is not null and nursync_private.viewer_role() is not null then
    select lower(email) into address from auth.users where id = submitter;
  else
    submitter := null;
    address := lower(trim(contact_email));
  end if;
  if address is null or address !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Provide a valid contact email.'; end if;
  if topic = 'Referral request' and nursync_private.viewer_role() is distinct from 'nurse' then
    raise exception 'Sign in as a nurse to request a referral.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(address, 9100));
  if (select count(*) from public.tickets where email = address and created_at > now() - interval '1 hour') >= 4 then
    raise exception 'Too many recent requests for this email. Please try again later.';
  end if;
  insert into public.tickets (member_id, email, category, subject, message)
  values (submitter, address, topic, trim(title), trim(details)) returning id into result;
  return result;
end;
$$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) as entry
    where entry->>'method' = 'password' and (entry->>'timestamp')::numeric >= extract(epoch from now()) - 300
  ) then raise exception 'Confirm your password again before deleting your account.'; end if;
  if exists (select 1 from public.members where id = auth.uid() and role = 'admin') then
    raise exception 'An administrator account must be removed by the database owner.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on all functions in schema nursync_private from public, anon, authenticated;
grant execute on function nursync_private.viewer_role(), nursync_private.verified_employer(uuid,text),
  nursync_private.has_applied(uuid) to anon, authenticated;
grant execute on function nursync_private.job_available(uuid), nursync_private.own_job(uuid) to authenticated;
grant execute on function nursync_private.cv_fields(jsonb,boolean) to authenticated;

revoke all on function public.read_shared_cv(uuid,boolean), public.set_cv_sharing(boolean,boolean),
  public.set_nfc_card(text), public.submit_application(uuid,text,boolean), public.change_application(uuid,text,timestamptz,text),
  public.review_job(uuid,text,text), public.manage_member(uuid,text,boolean), public.open_ticket(text,text,text,text),
  public.delete_my_account() from public, anon, authenticated;
grant execute on function public.read_shared_cv(uuid,boolean), public.open_ticket(text,text,text,text) to anon, authenticated;
grant execute on function public.set_cv_sharing(boolean,boolean), public.set_nfc_card(text), public.submit_application(uuid,text,boolean),
  public.change_application(uuid,text,timestamptz,text), public.review_job(uuid,text,text), public.manage_member(uuid,text,boolean),
  public.delete_my_account() to authenticated;

commit;
