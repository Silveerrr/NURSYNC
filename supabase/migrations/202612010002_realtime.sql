begin;

do $$
declare
  relation text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach relation in array array[
    'members', 'profiles', 'cvs', 'jobs', 'saved_jobs', 'applications', 'notifications', 'cpd_listings', 'tickets'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = relation
    ) then
      execute format('alter publication supabase_realtime add table public.%I', relation);
    end if;
  end loop;
end;
$$;

commit;
