begin;

alter table public.purchase_requests
  add column card_design text check (card_design is null or (card_design in ('clinical-teal','midnight','pearl') and item = 'card')),
  add column delivery_lat numeric(9,6) check (delivery_lat between -90 and 90),
  add column delivery_lng numeric(9,6) check (delivery_lng between -180 and 180),
  add constraint purchase_delivery_pin check (
    (delivery_lat is null and delivery_lng is null)
    or (delivery_lat is not null and delivery_lng is not null and fulfillment = 'delivery')
  );

create function public.request_nfc_card(method text, contact_phone text, delivery_address text,
  selected_design text, pin_lat numeric, pin_lng numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare order_id uuid;
begin
  if not coalesce(selected_design in ('clinical-teal','midnight','pearl'), false) then
    raise exception 'Choose an NFC card design.';
  end if;
  if method = 'delivery' and not coalesce(pin_lat between -90 and 90 and pin_lng between -180 and 180, false) then
    raise exception 'Place a valid pin for your delivery address.';
  end if;
  order_id := public.request_purchase('card',method,contact_phone,delivery_address);
  update public.purchase_requests set card_design = selected_design,
    delivery_lat = case when method = 'delivery' then pin_lat end,
    delivery_lng = case when method = 'delivery' then pin_lng end
  where id = order_id;
  return order_id;
end;
$$;
revoke all on function public.request_nfc_card(text,text,text,text,numeric,numeric) from public, anon;
grant execute on function public.request_nfc_card(text,text,text,text,numeric,numeric) to authenticated;

commit;
