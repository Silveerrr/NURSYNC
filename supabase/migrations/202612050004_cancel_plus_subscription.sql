begin;

create function public.cancel_plus_subscription(member_id uuid, expected_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nursync_private.viewer_role() is distinct from 'admin' then
    raise exception 'Administrator access required.';
  end if;

  update public.members set plus_until = null
  where id = member_id and role = 'nurse' and plus_until > now() and plus_until = expected_until;
  if not found then
    raise exception 'This subscription has changed or ended. Refresh the account to see its current status.';
  end if;
end;
$$;

revoke all on function public.cancel_plus_subscription(uuid,timestamptz) from public, anon;
grant execute on function public.cancel_plus_subscription(uuid,timestamptz) to authenticated;

commit;
