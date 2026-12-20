-- =====================================================================
-- CycleFlow: permanent product barcodes
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- Every product gets an EAN-13 barcode that never expires and never
-- changes: starts with 2 (the range reserved worldwide for a shop's own
-- numbering, so no fee and no clash with factory barcodes), then a running
-- number for your shop, then the standard check digit.
--   * New products with an empty barcode get one automatically.
--   * A barcode already on a product is never removed by an edit that
--     leaves the box empty.
--   * A barcode typed or scanned in (for example the maker's own barcode)
--     is kept exactly as entered.
--   * assign_missing_product_barcodes(shop) gives one to existing products.
-- =====================================================================

-- shop-wide running number (only the functions below can touch it)
create table if not exists public.barcode_counters (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  last_value bigint not null default 0
);
alter table public.barcode_counters enable row level security;
revoke all on public.barcode_counters from anon, authenticated;

-- check digit of the first 12 digits
create or replace function public._ean13_check(p_body text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare i int; s int := 0;
begin
  if p_body !~ '^[0-9]{12}$' then
    raise exception 'ean13_body_must_be_12_digits';
  end if;
  for i in 1..12 loop
    s := s + substr(p_body, i, 1)::int * case when i % 2 = 1 then 1 else 3 end;
  end loop;
  return ((10 - s % 10) % 10)::text;
end;
$$;

-- next free code for a shop
create or replace function public._next_product_barcode(p_org uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v bigint; v_body text; v_code text;
begin
  loop
    insert into barcode_counters (organization_id, last_value) values (p_org, 1)
    on conflict (organization_id) do update set last_value = barcode_counters.last_value + 1
    returning last_value into v;
    if v > 99999999999 then raise exception 'barcode_range_exhausted'; end if;
    v_body := '2' || lpad(v::text, 11, '0');
    v_code := v_body || public._ean13_check(v_body);
    -- skip a number somebody typed in by hand
    exit when not exists (select 1 from products where organization_id = p_org and barcode = v_code);
  end loop;
  return v_code;
end;
$$;
revoke execute on function public._ean13_check(text) from public, anon, authenticated;
revoke execute on function public._next_product_barcode(uuid) from public, anon, authenticated;

-- every new product gets a barcode; an existing one is never lost
create or replace function public._products_barcode_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.barcode := nullif(btrim(coalesce(new.barcode, '')), '');
  if tg_op = 'INSERT' then
    if new.barcode is null and new.organization_id is not null then
      new.barcode := public._next_product_barcode(new.organization_id);
    end if;
  elsif new.barcode is null then
    new.barcode := old.barcode;
  end if;
  return new;
end;
$$;
revoke execute on function public._products_barcode_guard() from public, anon, authenticated;

drop trigger if exists products_barcode_guard on public.products;
create trigger products_barcode_guard
  before insert or update of barcode on public.products
  for each row execute function public._products_barcode_guard();

-- two products in one shop can never share a barcode this system made
-- (skipped, with a notice, if you already have such duplicates)
do $$
begin
  if exists (
    select 1 from products where barcode ~ '^2[0-9]{12}$'
    group by organization_id, barcode having count(*) > 1
  ) then
    raise notice 'Duplicate shop-made barcodes already exist; unique index not created. Fix them, then run this file again.';
  else
    create unique index if not exists products_shop_barcode_uq
      on public.products (organization_id, barcode) where barcode ~ '^2[0-9]{12}$';
  end if;
end $$;

-- give a barcode to every product that has none (old products)
create or replace function public.assign_missing_product_barcodes(p_organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare r record; n integer := 0;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager')
  ) then
    raise exception 'not_authorized: only owners, admins and managers can create barcodes';
  end if;

  for r in
    select id from products
    where organization_id = p_organization_id and nullif(btrim(coalesce(barcode, '')), '') is null
    order by created_at, id
  loop
    update products set barcode = public._next_product_barcode(p_organization_id) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.assign_missing_product_barcodes(uuid) from public, anon;
grant execute on function public.assign_missing_product_barcodes(uuid) to authenticated;

-- To give barcodes to your existing products, run this once (replace the shop id),
-- or use the "Create missing barcodes" button on the Barcode labels page:
--   select public.assign_missing_product_barcodes('<your shop id>');
