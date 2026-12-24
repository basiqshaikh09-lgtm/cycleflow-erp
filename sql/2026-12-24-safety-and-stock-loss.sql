-- =====================================================================
-- CycleFlow: owner protection, stock losses in the books, low-stock list (24 Dec 2026)
-- Run AFTER 2026-12-24-opening-balances.sql.
-- 1. An admin could make themselves owner, or remove the owner, by going around the
--    screens. Now team roles change only through the app's own team functions, and the
--    owner of a shop cannot be changed by anyone from the app.
-- 2. Damaged, lost and found stock is now booked: value at purchase price goes to a new
--    account 5200 Stock Loss, and Profit & Loss shows "Stock loss (damaged or lost)".
--    Stock added by hand ("Correction" and the + button) goes to Owner's Equity, never profit.
--    Adjustments made BEFORE this file are not booked.
-- 3. get_low_stock: a short list for the notification bell (works with any catalogue size).
-- Safe to run more than once.
-- =====================================================================

begin;

-- 1. team and ownership -------------------------------------------------------
-- Adding and removing members goes through the app's server (which checks the role), and
-- new shops through create_organization_with_owner. Nobody writes this table directly.
drop policy if exists "owners and admins can add members" on public.org_members;
drop policy if exists "owners and admins can update members" on public.org_members;
drop policy if exists "owners and admins can delete members" on public.org_members;

create or replace function public._owner_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('authenticated', 'anon') and
     (new.id, new.owner_id, new.is_active, new.created_at) is distinct from (old.id, old.owner_id, old.is_active, old.created_at) then
    raise exception 'not_authorized: the owner of a shop cannot be changed here';
  end if;
  return new;
end;
$function$;
revoke execute on function public._owner_guard() from public, anon, authenticated;
drop trigger if exists owner_guard on public.organizations;
create trigger owner_guard before update on public.organizations for each row execute function public._owner_guard();

-- 2. stock losses -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._ensure_account(p_org uuid, p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_name text; v_type text;
begin
  select id into v_id from chart_of_accounts
  where organization_id = p_org and code = p_code order by id limit 1;
  if v_id is not null then return v_id; end if;

  select t.name, t.type into v_name, v_type from (values
    ('1000', 'Cash', 'asset'),
    ('1010', 'Bank', 'asset'),
    ('1100', 'Accounts Receivable', 'asset'),
    ('1200', 'Inventory', 'asset'),
    ('1300', 'GST Input Credit', 'asset'),
    ('2000', 'Accounts Payable', 'liability'),
    ('2100', 'GST Payable', 'liability'),
    ('3000', 'Owner''s Equity', 'equity'),
    ('4000', 'Sales Revenue', 'revenue'),
    ('5000', 'Cost of Goods Sold', 'expense'),
    ('5100', 'Operating Expenses', 'expense'),
    ('5200', 'Stock Loss', 'expense')
  ) as t(code, name, type) where t.code = p_code;

  if v_name is null then raise exception 'invalid_account: unknown account code %', p_code; end if;

  insert into chart_of_accounts (organization_id, code, name, type)
  values (p_org, p_code, v_name, v_type)
  on conflict do nothing;

  select id into v_id from chart_of_accounts
  where organization_id = p_org and code = p_code order by id limit 1;
  return v_id;
end;
$function$;
revoke execute on function public._ensure_account(uuid, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.adjust_stock(p_organization_id uuid, p_product_id uuid, p_warehouse_id uuid, p_delta integer, p_type text, p_reference_type text DEFAULT NULL::text, p_reference_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_qty int; v_new_warehouse_qty int; v_new_total int; v_ledger uuid; v_value numeric; v_other text; v_name text;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if p_delta > 0 and exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid() and role = 'mechanic'
  ) then
    raise exception 'not_authorized: your role cannot add stock';
  end if;
  if not exists (select 1 from products where id = p_product_id and organization_id = p_organization_id) then
    raise exception 'not_found: product not found';
  end if;
  if not exists (select 1 from warehouses where id = p_warehouse_id and organization_id = p_organization_id) then
    raise exception 'not_found: warehouse not found';
  end if;

  insert into warehouse_stock (organization_id, product_id, warehouse_id, quantity, updated_at)
  values (p_organization_id, p_product_id, p_warehouse_id, 0, now())
  on conflict (product_id, warehouse_id) do nothing;

  select quantity into v_current_qty from warehouse_stock
  where product_id = p_product_id and warehouse_id = p_warehouse_id for update;

  v_new_warehouse_qty := v_current_qty + p_delta;
  if v_new_warehouse_qty < 0 then
    raise exception 'insufficient_stock: not enough stock in this warehouse';
  end if;

  update warehouse_stock set quantity = v_new_warehouse_qty, updated_at = now()
  where product_id = p_product_id and warehouse_id = p_warehouse_id;

  select coalesce(sum(quantity), 0) into v_new_total from warehouse_stock where product_id = p_product_id;
  update products set stock = v_new_total where id = p_product_id;

  insert into stock_ledger (
    organization_id, product_id, warehouse_id, type, quantity, balance_after,
    reference_type, reference_id, notes, created_by
  ) values (
    p_organization_id, p_product_id, p_warehouse_id, p_type, p_delta, v_new_total,
    p_reference_type, p_reference_id, p_notes, auth.uid()
  )
  returning id into v_ledger;

  -- stock changed by hand: the books follow, at purchase price
  --   damaged / lost / found   -> Stock Loss (an expense; "found" reduces it)
  --   correction / quick add   -> Owner's Equity, so adding stock never looks like profit
  if p_type in ('damaged', 'lost', 'found', 'correction', 'restock') then
    select name, round(abs(p_delta) * coalesce(purchase_price, 0), 2) into v_name, v_value from products where id = p_product_id;
    v_other := case when p_type in ('damaged', 'lost', 'found') then '5200' else '3000' end;
    if v_value > 0 then
      perform public._post_journal(p_organization_id, 'Stock ' || p_type || ': ' || abs(p_delta) || ' x ' || v_name, 'stock_adjustment', v_ledger,
        jsonb_build_array(
          jsonb_build_object('account_code', '1200', 'debit', case when p_delta > 0 then v_value else 0 end, 'credit', case when p_delta < 0 then v_value else 0 end),
          jsonb_build_object('account_code', v_other, 'debit', case when p_delta < 0 then v_value else 0 end, 'credit', case when p_delta > 0 then v_value else 0 end)),
        'stockadj:' || v_ledger::text);
    end if;
  end if;

  return v_new_total;
end;
$function$;

create or replace function public.get_profit_loss(p_organization_id uuid, p_from date default null::date, p_to date default null::date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_tz text; v_start timestamptz; v_end timestamptz;
  v_sales numeric; v_returns numeric; v_cogs numeric; v_returned_cost numeric;
  v_expenses jsonb; v_expenses_total numeric; v_invoices int;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see profit and loss';
  end if;

  v_tz := public._org_tz(p_organization_id);
  v_start := case when p_from is null then '-infinity'::timestamptz else (p_from::timestamp at time zone v_tz) end;
  v_end := case when p_to is null then 'infinity'::timestamptz else ((p_to + 1)::timestamp at time zone v_tz) end;

  select count(*),
         coalesce(sum(
           coalesce(taxable_value, subtotal - discount)
           - case when total > 0 then written_off * coalesce(taxable_value, subtotal - discount) / total else 0 end), 0)
  into v_invoices, v_sales
  from sales_invoices
  where organization_id = p_organization_id and type = 'invoice' and created_at >= v_start and created_at < v_end;

  select coalesce(sum(total - tax_amount), 0) into v_returns
  from credit_notes
  where organization_id = p_organization_id and created_at >= v_start and created_at < v_end;

  select coalesce(sum(i.quantity * coalesce(i.unit_cost, p.purchase_price, 0)), 0) into v_cogs
  from sales_invoice_items i
  join sales_invoices s on s.id = i.invoice_id
  left join products p on p.id = i.product_id
  where s.organization_id = p_organization_id and s.type = 'invoice' and s.created_at >= v_start and s.created_at < v_end;

  select coalesce(sum(ci.quantity * coalesce(ci.unit_cost, p.purchase_price, 0)), 0) into v_returned_cost
  from credit_note_items ci
  join credit_notes c on c.id = ci.credit_note_id
  left join products p on p.id = ci.product_id
  where c.organization_id = p_organization_id and c.created_at >= v_start and c.created_at < v_end;

  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'amount', x.amount) order by x.amount desc), '[]'::jsonb),
         coalesce(sum(x.amount), 0)
  into v_expenses, v_expenses_total
  from (
    select coalesce(ec.name, 'Uncategorized') as name, sum(e.amount) as amount
    from expenses e
    left join expense_categories ec on ec.id = e.category_id
    where e.organization_id = p_organization_id
      and e.expense_date >= (case when p_from is null then date '0001-01-01' else p_from end)
      and e.expense_date <= (case when p_to is null then date '9999-12-31' else p_to end)
    group by coalesce(ec.name, 'Uncategorized')
    union all
    select 'Stock loss (damaged or lost)', sum(l.debit - l.credit)
    from journal_entry_lines l
    join journal_entries j on j.id = l.journal_entry_id
    join chart_of_accounts a on a.id = l.account_id
    where j.organization_id = p_organization_id and j.reference_type = 'stock_adjustment' and a.code = '5200'
      and j.entry_date >= coalesce(p_from, date '0001-01-01') and j.entry_date <= coalesce(p_to, date '9999-12-31')
    having sum(l.debit - l.credit) <> 0
  ) x;

  return jsonb_build_object(
    'invoice_count', v_invoices,
    'sales', round(v_sales - v_returns),
    'returns', round(v_returns),
    'cogs', round(v_cogs - v_returned_cost),
    'expenses', v_expenses,
    'expenses_total', v_expenses_total,
    'cost_basis', 'saved_at_sale'
  );
end;
$function$;
grant execute on function public.get_profit_loss(uuid, date, date) to authenticated;

-- 3. low stock ----------------------------------------------------------------
create or replace function public.get_low_stock(p_organization_id uuid, p_limit int default 15)
returns table (id uuid, name text, stock int, min_stock int, total bigint)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from org_members m where m.organization_id = p_organization_id and m.user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  return query
    select p.id, p.name, p.stock, p.min_stock, count(*) over ()
    from products p where p.organization_id = p_organization_id and p.stock <= p.min_stock
    order by p.stock - p.min_stock, p.name limit least(greatest(coalesce(p_limit, 15), 1), 50);
end;
$function$;
revoke execute on function public.get_low_stock(uuid, int) from public, anon;
grant execute on function public.get_low_stock(uuid, int) to authenticated;

commit;

-- Check: team_rules_left = 0, guard_ready = 1, low_stock_ready = 1
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'org_members' and cmd <> 'SELECT') as team_rules_left,
       (select count(*) from pg_trigger where tgname = 'owner_guard') as guard_ready,
       (select count(*) from pg_proc where proname = 'get_low_stock') as low_stock_ready;
