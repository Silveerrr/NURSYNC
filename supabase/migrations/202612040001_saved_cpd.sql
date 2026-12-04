begin;

create table public.saved_cpd (
  nurse_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  cpd_id uuid not null references public.cpd_listings(id) on delete cascade,
  primary key (nurse_id, cpd_id)
);
create index saved_cpd_listing_idx on public.saved_cpd (cpd_id);
alter table public.saved_cpd enable row level security;

revoke all on table public.saved_cpd from public, anon, authenticated;
grant select, delete on public.saved_cpd to authenticated;
grant insert (cpd_id) on public.saved_cpd to authenticated;

create policy saved_cpd_read on public.saved_cpd for select to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');
create policy saved_cpd_add on public.saved_cpd for insert to authenticated
with check (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse'
  and exists (select 1 from public.cpd_listings listing where listing.id = cpd_id and listing.published));
create policy saved_cpd_remove on public.saved_cpd for delete to authenticated
using (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse');

alter publication supabase_realtime add table public.saved_cpd;

commit;
