begin;

alter table public.purchase_requests add column cardholder_name text check (
  cardholder_name is null or (item = 'card' and length(cardholder_name) between 1 and 40
    and cardholder_name !~ '[[:cntrl:]]')
);

create function public.request_nfc_card(method text, contact_phone text, delivery_address text,
  selected_design text, pin_lat numeric, pin_lng numeric, printed_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  order_id uuid;
  name_to_print text := nullif(trim(printed_name), '');
begin
  if length(name_to_print) > 40 or name_to_print ~ '[[:cntrl:]]' then
    raise exception 'Enter a cardholder name of up to 40 characters.';
  end if;
  order_id := public.request_nfc_card(method, contact_phone, delivery_address, selected_design, pin_lat, pin_lng);
  update public.purchase_requests set cardholder_name = name_to_print where id = order_id;
  return order_id;
end;
$$;

revoke all on function public.request_nfc_card(text,text,text,text,numeric,numeric,text) from public, anon;
grant execute on function public.request_nfc_card(text,text,text,text,numeric,numeric,text) to authenticated;

commit;
