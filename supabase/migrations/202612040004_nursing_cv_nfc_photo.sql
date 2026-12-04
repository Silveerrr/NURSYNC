begin;

alter table public.cvs
  add column share_card_photo boolean not null default false,
  drop constraint cvs_template_check,
  add constraint cvs_template_check check (template in ('clinical', 'classic', 'modern', 'executive', 'nursing'));

create function public.set_cv_sharing(make_visible boolean, include_contacts boolean, include_card_photo boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.set_cv_sharing(make_visible, include_contacts);
  update public.cvs set share_card_photo = include_card_photo where id = auth.uid();
end;
$$;

revoke all on function public.set_cv_sharing(boolean,boolean,boolean) from public, anon, authenticated;
grant execute on function public.set_cv_sharing(boolean,boolean,boolean) to authenticated;

create or replace function public.read_shared_cv(token uuid, from_card boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', nursync_private.cv_fields(c.data, c.share_contacts), 'template', c.template)
    || case when p.photo is not null then jsonb_build_object('photo', p.photo) else '{}'::jsonb end
  from public.cvs c join public.members m on m.id = c.id join auth.users u on u.id = c.id
  left join public.profiles p on p.id = c.id and from_card and c.share_card_photo
  where c.visible and not m.suspended and m.role = 'nurse' and u.email_confirmed_at is not null
    and ((from_card and c.card_id = token) or (not from_card and c.share_id = token));
$$;

commit;
