begin;

create table public.job_leads (
  id integer generated always as identity primary key,
  title text not null,
  company text not null,
  location text not null,
  work_type text not null default '',
  salary text not null default '',
  deadline date,
  qualifications text not null,
  description text not null,
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  alternate_url text check (alternate_url ~ '^https://[^[:space:]]+$'),
  search_link boolean not null default false
);
alter table public.job_leads enable row level security;
revoke all on public.job_leads from public, anon, authenticated;
grant select on public.job_leads to anon, authenticated;
create policy job_leads_public on public.job_leads for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.job_leads;

alter table public.cpd_listings
  add column source_listing boolean not null default false,
  add column end_date date check (end_date >= start_date),
  add column venue text not null default '' check (length(venue) <= 300),
  add column schedule text not null default '' check (length(schedule) <= 300),
  add column description text not null default '' check (length(description) <= 4000),
  drop constraint cpd_listings_check,
  drop constraint cpd_listings_kind_check,
  drop constraint cpd_listings_mode_check,
  add constraint cpd_listings_publication_check check (
    not published or (length(trim(accreditation)) > 0 and (source_listing or units is not null))
  ),
  add constraint cpd_listings_kind_check check (kind in ('Seminar','Webinar','Training','Conference','Symposium')),
  add constraint cpd_listings_mode_check check (mode in ('Online','In person','Hybrid','See provider'));

grant insert (end_date, venue, schedule, description), update (end_date, venue, schedule, description)
  on public.cpd_listings to authenticated;

commit;
