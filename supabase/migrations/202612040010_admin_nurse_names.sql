begin;

create function public.admin_nurse_names(nurse_ids uuid[])
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select nurse.id, nullif(trim(profile.name), '')
  from public.members nurse
  left join public.profiles profile on profile.id = nurse.id
  where (select nursync_private.viewer_role()) = 'admin'
    and nurse.role = 'nurse'
    and nurse.id = any(nurse_ids);
$$;

revoke all on function public.admin_nurse_names(uuid[]) from public, anon;
grant execute on function public.admin_nurse_names(uuid[]) to authenticated;

commit;
