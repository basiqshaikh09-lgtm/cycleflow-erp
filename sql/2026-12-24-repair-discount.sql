-- =====================================================================
-- CycleFlow: repair bills - selling prices, discount, and correct GST (24 Dec 2026)
-- * NEW repair tickets use prices that INCLUDE GST (labour and parts), the same as
--   POS bills. GST is worked out inside the total, after the discount.
-- * Tickets that already exist keep the old way (GST added on top), so no old
--   total changes by itself.
-- * New: a bill discount on a repair (owner, admin, manager, staff - same as POS).
-- * GST is now always worked out by the database. Before, a labour-only repair
--   showed GST 0 until somebody pressed a GST button.
-- * Closed a gap: a part could be added to ANOTHER shop's repair by someone
--   technical, and repair amounts could be edited directly.
-- Safe to run more than once.
-- =====================================================================

begin;

alter table public.repair_tickets add column if not exists discount numeric not null default 0;
alter table public.repair_tickets add column if not exists price_mode text;
update public.repair_tickets set price_mode = 'exclusive' where price_mode is null;
alter table public.repair_tickets alter column price_mode set default 'inclusive';
alter table public.repair_tickets alter column price_mode set not null;

create or replace function public._repair_amounts()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare v_gross numeric; v_net numeric;
begin
  -- a person using the app directly may create a ticket and change its status or notes, not its amounts
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.actual_cost := 0; new.discount := 0; new.price_mode := 'inclusive';
    elsif (new.organization_id, new.actual_cost, new.labor_cost, new.discount, new.price_mode, new.tax_percent, new.tax_amount)
       is distinct from (old.organization_id, old.actual_cost, old.labor_cost, old.discount, old.price_mode, old.tax_percent, old.tax_amount) then
      raise exception 'not_authorized: repair amounts change only through parts, discount and GST';
    end if;
  end if;

  if tg_op = 'UPDATE' and (new.actual_cost, new.labor_cost, new.discount, new.price_mode, new.tax_percent, new.tax_amount)
     is not distinct from (old.actual_cost, old.labor_cost, old.discount, old.price_mode, old.tax_percent, old.tax_amount) then
    return new;
  end if;

  if coalesce(new.labor_cost, 0) < 0 then raise exception 'invalid_amount: labour cannot be negative'; end if;
  if new.tax_percent not in (0, 5, 18, 40) then raise exception 'invalid_tax_rate: % is not a valid GST rate', new.tax_percent; end if;
  v_gross := coalesce(new.labor_cost, 0) + coalesce(new.actual_cost, 0);
  if new.discount < 0 or new.discount > v_gross then
    raise exception 'invalid_discount: the discount is more than the repair amount';
  end if;
  v_net := v_gross - new.discount;
  new.tax_amount := case when new.price_mode = 'inclusive'
    then 2 * round(v_net * new.tax_percent / (100 + new.tax_percent) / 2)  -- even, so CGST = SGST (same as POS)
    else v_net * new.tax_percent / 100 end;
  return new;
end;
$function$;
revoke execute on function public._repair_amounts() from public, anon, authenticated;
drop trigger if exists repair_amounts on public.repair_tickets;
create trigger repair_amounts before insert or update on public.repair_tickets
  for each row execute function public._repair_amounts();

create or replace function public.set_repair_discount(p_repair_id uuid, p_discount numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_org uuid; v_status text;
begin
  select organization_id, status into v_org, v_status from repair_tickets where id = p_repair_id for update;
  if v_org is null or not exists (select 1 from org_members where organization_id = v_org and user_id = auth.uid()) then
    raise exception 'not_found: repair ticket not found';
  end if;
  if not exists (select 1 from org_members where organization_id = v_org and user_id = auth.uid()
                 and role in ('owner', 'admin', 'manager', 'staff')) then
    raise exception 'not_authorized: your role cannot give a discount';
  end if;
  if v_status = 'cancelled' then raise exception 'invalid_request: this repair is cancelled'; end if;
  update repair_tickets set discount = round(coalesce(p_discount, 0)) where id = p_repair_id;
end;
$function$;
revoke execute on function public.set_repair_discount(uuid, numeric) from public, anon;
grant execute on function public.set_repair_discount(uuid, numeric) to authenticated;

-- same as before, plus the two checks
CREATE OR REPLACE FUNCTION public.add_repair_part(p_organization_id uuid, p_repair_id uuid, p_product_id uuid, p_quantity integer, p_cost numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_warehouse_id uuid;
  v_actual_cost numeric;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
  ) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'invalid_quantity: quantity must be positive';
  end if;
  if p_cost is null or p_cost < 0 then
    raise exception 'invalid_amount: the price cannot be negative';
  end if;
  -- the repair must belong to this shop (this check was missing)
  if not exists (select 1 from repair_tickets where id = p_repair_id and organization_id = p_organization_id) then
    raise exception 'not_found: repair ticket not found';
  end if;

  insert into repair_parts (repair_id, product_id, quantity, cost)
  values (p_repair_id, p_product_id, p_quantity, p_cost);

  select id into v_warehouse_id from warehouses
  where organization_id = p_organization_id and is_default = true limit 1;

  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default)
    values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  perform public.adjust_stock(
    p_organization_id, p_product_id, v_warehouse_id,
    -p_quantity, 'repair', 'repair_ticket', p_repair_id, null
  );

  select actual_cost into v_actual_cost from repair_tickets where id = p_repair_id;
  update repair_tickets set actual_cost = coalesce(v_actual_cost, 0) + (p_quantity * p_cost)
  where id = p_repair_id;
end;
$function$;

-- parts are only added through add_repair_part (which also moves the stock)
drop policy if exists "members can insert repair parts" on public.repair_parts;

commit;

-- Check: repairs_ready = 2 (two new columns), and every old ticket kept the old way
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'repair_tickets'
          and column_name in ('discount', 'price_mode')) as repairs_ready,
       (select count(*) from repair_tickets where price_mode = 'exclusive') as old_tickets,
       (select count(*) from repair_tickets where price_mode = 'inclusive') as new_tickets;
