-- =====================================================================
-- CycleFlow: money and stock can only change through the app's safe functions
-- (written 21-22 Dec 2026)
--
-- Before: anyone logged in to a shop could, with a little technical knowledge,
-- write straight into some tables and skip the checks: create a sales or
-- purchase bill with no accounting entry, change a product's stock, a
-- customer's dues or a supplier's balance, or edit warehouse stock.
-- After:
--  * sales bills: the app may still save QUOTATIONS and SALES ORDERS directly
--    (as it does today); real invoices only through complete_sale
--  * purchase bills, sales returns, stock history: only through the functions
--  * warehouse stock: read-only for users (changes only via stock movements)
--  * product stock, customer dues, supplier balances: cannot be typed in or
--    edited directly. Everything else on those records (name, price, phone...)
--    can still be edited as before.
-- The app's own screens already work this way, so nothing visible changes.
-- Another shop's data was already separate; this is about people INSIDE a shop.
-- Safe to run more than once.
-- =====================================================================

begin;

-- 1. Bills, returns and stock history: only the functions write these ---------------
drop policy if exists "members can insert purchase invoices" on public.purchase_invoices;
drop policy if exists "members can insert purchase invoice items" on public.purchase_invoice_items;
drop policy if exists "members can insert credit notes" on public.credit_notes;
drop policy if exists "members can insert credit note items" on public.credit_note_items;
drop policy if exists "members can insert stock ledger" on public.stock_ledger;

-- 2. Sales documents: only quotations and sales orders may be saved directly ---------
drop policy if exists "members can insert sales invoices" on public.sales_invoices;
drop policy if exists "members can insert quotations and orders" on public.sales_invoices;
create policy "members can insert quotations and orders" on public.sales_invoices
  for insert with check (
    organization_id in (select public.user_org_ids())
    and type in ('quotation', 'sales_order')
    and amount_paid = 0 and amount_due = 0 and written_off = 0
    and converted_to_invoice_id is null
  );

drop policy if exists "members can insert sales invoice items" on public.sales_invoice_items;
drop policy if exists "members can insert quotation and order items" on public.sales_invoice_items;
create policy "members can insert quotation and order items" on public.sales_invoice_items
  for insert with check (
    invoice_id in (
      select id from public.sales_invoices
      where organization_id in (select public.user_org_ids())
        and type in ('quotation', 'sales_order')
    )
  );

-- 3. Warehouse stock: read-only for users ------------------------------------------
drop policy if exists "members can manage warehouse stock" on public.warehouse_stock;
drop policy if exists "members can view warehouse stock" on public.warehouse_stock;
create policy "members can view warehouse stock" on public.warehouse_stock
  for select using (organization_id in (select public.user_org_ids()));

-- 4. Stock and balances: only the functions may change them -------------------------
-- The app's functions run as the database owner; a person using the app directly
-- runs as "authenticated". Only the second is stopped.
create or replace function public._balance_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare v_col text; v_old numeric; v_new numeric;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  v_col := case tg_table_name
             when 'products' then 'stock'
             when 'customers' then 'pending_amount'
             when 'suppliers' then 'outstanding_amount'
           end;

  v_new := (to_jsonb(new) ->> v_col)::numeric;
  if tg_op = 'INSERT' then
    if coalesce(v_new, 0) <> 0 then
      raise exception 'not_authorized: % must start at 0; it changes only through stock movements, bills and payments', v_col;
    end if;
  else
    v_old := (to_jsonb(old) ->> v_col)::numeric;
    if v_new is distinct from v_old then
      raise exception 'not_authorized: % can only change through stock movements, bills and payments', v_col;
    end if;
  end if;
  return new;
end;
$function$;

revoke execute on function public._balance_guard() from public, anon, authenticated;

drop trigger if exists products_stock_guard on public.products;
create trigger products_stock_guard before insert or update of stock on public.products
  for each row execute function public._balance_guard();

drop trigger if exists customers_balance_guard on public.customers;
create trigger customers_balance_guard before insert or update of pending_amount on public.customers
  for each row execute function public._balance_guard();

drop trigger if exists suppliers_balance_guard on public.suppliers;
create trigger suppliers_balance_guard before insert or update of outstanding_amount on public.suppliers
  for each row execute function public._balance_guard();

commit;

-- Check: the rules that can still WRITE to money and stock tables.
-- Expected: only the two quotation rules on sales_invoices / sales_invoice_items.
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('sales_invoices', 'sales_invoice_items', 'purchase_invoices', 'purchase_invoice_items',
                    'credit_notes', 'credit_note_items', 'stock_ledger', 'warehouse_stock')
  and cmd <> 'SELECT'
order by 1, 2;
