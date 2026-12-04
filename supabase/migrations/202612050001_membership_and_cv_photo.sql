begin;

alter table public.members add column plus_until timestamptz;
alter table public.cvs add column photo_override text check (
  length(photo_override) <= 240000 and photo_override ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'
);
grant update (photo_override) on public.cvs to authenticated;

create function nursync_private.has_plus(owner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = owner_id and role = 'nurse' and not suspended and plus_until > now());
$$;
revoke all on function nursync_private.has_plus(uuid) from public, anon, authenticated;

create function nursync_private.limit_free_cv() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.template not in ('clinical','classic') and (new.data,new.template,new.photo_override) is distinct from (old.data,old.template,old.photo_override)
    and not nursync_private.has_plus(new.id) then
    raise exception 'Choose Clinical or Classic, or activate NURSYNC Plus to save this template.';
  end if;
  if new.photo_override is distinct from old.photo_override then new.revision := old.revision + 1; end if;
  return new;
end;
$$;
create trigger limit_free_cv before update on public.cvs for each row execute function nursync_private.limit_free_cv();

create or replace function public.set_nfc_card(action text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  if action = 'activate' then
    if not nursync_private.has_plus(auth.uid()) then raise exception 'NURSYNC Plus is required for NFC.'; end if;
    update public.cvs set card_id = coalesce(card_id, gen_random_uuid())
    where id = auth.uid() and visible returning card_id into result;
    if not found then raise exception 'Enable CV sharing before linking a card.'; end if;
  elsif action = 'revoke' then
    update public.cvs set card_id = null where id = auth.uid();
  else raise exception 'Invalid NFC card action.';
  end if;
  return result;
end;
$$;

create or replace function public.read_shared_cv(token uuid, from_card boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', nursync_private.cv_fields(c.data, c.share_contacts), 'template', c.template)
    || case when from_card and c.share_card_photo and coalesce(c.photo_override,p.photo) is not null
         then jsonb_build_object('photo',coalesce(c.photo_override,p.photo)) else '{}'::jsonb end
  from public.cvs c join public.members m on m.id = c.id join auth.users u on u.id = c.id
  left join public.profiles p on p.id = c.id and from_card and c.share_card_photo
  where c.visible and not m.suspended and m.role = 'nurse' and u.email_confirmed_at is not null
    and ((from_card and c.card_id = token and nursync_private.has_plus(c.id)) or (not from_card and c.share_id = token));
$$;

create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  nurse_id uuid not null references public.members(id) on delete cascade,
  item text not null check (item in ('plus','card')),
  price_pesos integer generated always as (case item when 'plus' then 249 else 149 end) stored,
  fulfillment text not null check (fulfillment in ('membership','delivery','pickup')),
  phone text not null default '' check (length(phone) <= 60),
  address text not null default '' check (length(address) <= 600),
  status text not null default 'pending' check (status in ('pending','confirmed','fulfilled','cancelled')),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create unique index one_pending_purchase_per_item on public.purchase_requests(nurse_id,item) where status = 'pending';
alter table public.purchase_requests enable row level security;
revoke all on public.purchase_requests from public, anon, authenticated;
grant select on public.purchase_requests to authenticated;
create policy purchase_requests_read on public.purchase_requests for select to authenticated using (
  (nurse_id = (select auth.uid()) and (select nursync_private.viewer_role()) = 'nurse')
  or (select nursync_private.viewer_role()) = 'admin'
);

create function public.request_purchase(product text, method text, contact_phone text, delivery_address text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare request_id uuid;
begin
  if nursync_private.viewer_role() is distinct from 'nurse' then raise exception 'A nurse account is required.'; end if;
  if not coalesce((product = 'plus' and method = 'membership') or (product = 'card' and method in ('delivery','pickup')),false) then
    raise exception 'Choose a valid purchase option.';
  end if;
  if product = 'card' and (coalesce(trim(contact_phone),'') !~ '^[+0-9(). -]{7,60}$'
    or (method = 'delivery' and length(trim(coalesce(delivery_address,''))) < 8)) then
    raise exception 'Enter a contact phone and a complete address for delivery.';
  end if;
  insert into public.purchase_requests(nurse_id,item,fulfillment,phone,address)
    values(auth.uid(),product,method,case when product = 'card' then trim(contact_phone) else '' end,
      case when method = 'delivery' then trim(delivery_address) else '' end)
  on conflict (nurse_id,item) where status = 'pending' do nothing returning id into request_id;
  if request_id is null then raise exception 'You already have a pending request for this item.'; end if;
  return request_id;
end;
$$;

create function public.resolve_purchase(request_id uuid, decision text, team_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare request public.purchase_requests%rowtype;
begin
  if nursync_private.viewer_role() is distinct from 'admin' then raise exception 'Administrator access required.'; end if;
  select * into request from public.purchase_requests where id = request_id for update;
  if found and decision = 'message' and request.status in ('pending','confirmed') then
    update public.purchase_requests set note = trim(coalesce(team_note,'')) where id = request_id;
    return;
  end if;
  if not found or not coalesce((request.status = 'pending' and decision in ('confirmed','cancelled'))
    or (request.item = 'card' and request.status = 'confirmed' and decision in ('fulfilled','cancelled')),false) then
    raise exception 'This purchase action is unavailable.';
  end if;
  if request.item = 'plus' and decision = 'confirmed' then
    update public.members set plus_until = greatest(coalesce(plus_until,now()), now()) + interval '1 month'
    where id = request.nurse_id and role = 'nurse' and not suspended;
    if not found then raise exception 'The nurse account is unavailable.'; end if;
  end if;
  update public.purchase_requests set status = decision, note = trim(coalesce(team_note,'')) where id = request_id;
end;
$$;
revoke all on function public.request_purchase(text,text,text,text), public.resolve_purchase(uuid,text,text) from public, anon;
grant execute on function public.request_purchase(text,text,text,text), public.resolve_purchase(uuid,text,text) to authenticated;
alter publication supabase_realtime add table public.purchase_requests;
commit;
