begin;

create table public.external_job_applications (
  nurse_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  listing_key text not null check (
    char_length(listing_key) <= 1000 and
    (listing_key ~ '^lead:[0-9]+$' or listing_key like 'jooble:https://ph.jooble.org/%')
  ),
  title text not null check (char_length(trim(title)) between 1 and 250),
  company text not null default '' check (char_length(company) <= 250),
  location text not null default '' check (char_length(location) <= 250),
  listing_url text not null check (listing_url like 'https://%' and char_length(listing_url) <= 2048),
  created_at timestamptz not null default now(),
  primary key (nurse_id, listing_key)
);

alter table public.external_job_applications enable row level security;
revoke all on table public.external_job_applications from public, anon, authenticated;
grant select, delete on public.external_job_applications to authenticated;
grant insert (listing_key, title, company, location, listing_url) on public.external_job_applications to authenticated;

create policy external_job_applications_own on public.external_job_applications to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
with check (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');

alter publication supabase_realtime add table public.external_job_applications;

commit;
