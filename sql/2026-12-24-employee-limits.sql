-- =====================================================================
-- CycleFlow: tighter database limits for employee logins (24 Dec 2026)
-- Until now several tables could be read or changed by ANY login of the shop
-- if someone technical went around the screens. After this file:
--   * Suppliers, purchase bills, purchase orders, supplier payments, purchase
--     returns, dashboard totals: only owner, admin, manager, accountant
--   * Booking purchases, supplier payments and purchase returns: same people
--   * Product prices/details, coupons, warehouse names: owner, admin, manager
--   * Adding a new product: owner, admin, manager, staff (not mechanic)
--   * Changing a customer (credit limit etc.): owner, admin, manager, accountant
--   * Deleting products, customers, suppliers, warehouses: owner and admin
-- Staff can still bill in POS, pick or quickly add a customer, take payments,
-- add stock and add products. Mechanics can still do repairs.
-- No data is changed. Safe to run more than once.
-- Run AFTER 2026-12-24-salaries-attendance.sql.
-- =====================================================================

begin;

-- shops where the signed-in person has an office role / a manager role
create or replace function public._office_org_ids()
returns setof uuid language sql stable security definer set search_path to 'public'
as $function$
  select organization_id from org_members
  where user_id = auth.uid() and role in ('owner', 'admin', 'manager', 'accountant');
$function$;
create or replace function public._manager_org_ids()
returns setof uuid language sql stable security definer set search_path to 'public'
as $function$
  select organization_id from org_members
  where user_id = auth.uid() and role in ('owner', 'admin', 'manager');
$function$;
create or replace function public._admin_org_ids()
returns setof uuid language sql stable security definer set search_path to 'public'
as $function$
  select organization_id from org_members
  where user_id = auth.uid() and role in ('owner', 'admin');
$function$;
create or replace function public._seller_org_ids()
returns setof uuid language sql stable security definer set search_path to 'public'
as $function$
  select organization_id from org_members
  where user_id = auth.uid() and role in ('owner', 'admin', 'manager', 'staff');
$function$;
revoke execute on function public._office_org_ids(), public._manager_org_ids(), public._admin_org_ids(), public._seller_org_ids() from public, anon;
grant execute on function public._office_org_ids(), public._manager_org_ids(), public._admin_org_ids(), public._seller_org_ids() to authenticated;

-- remove the old rules for exactly these actions, whatever they are called
do $drop$
declare r record;
begin
  for r in
    select p.policyname, p.tablename from pg_policies p
    join (values
      ('products','INSERT'),('products','UPDATE'),('products','DELETE'),
      ('coupons','INSERT'),('coupons','UPDATE'),('coupons','DELETE'),
      ('customers','UPDATE'),('customers','DELETE'),
      ('suppliers','SELECT'),('suppliers','INSERT'),('suppliers','UPDATE'),('suppliers','DELETE'),
      ('purchase_invoices','SELECT'),('purchase_invoice_items','SELECT'),('purchase_payments','SELECT'),
      ('purchase_orders','SELECT'),('purchase_orders','INSERT'),('purchase_orders','UPDATE'),
      ('purchase_order_items','SELECT'),('purchase_order_items','INSERT'),
      ('purchase_invoice_attachments','SELECT'),('purchase_invoice_attachments','INSERT'),('purchase_invoice_attachments','DELETE'),
      ('debit_notes','SELECT'),('debit_note_items','SELECT'),
      ('warehouses','UPDATE'),('warehouses','DELETE'),
      ('accounting_failures','SELECT'),('accounting_failures','UPDATE'),
      ('chart_of_accounts','INSERT'),
      ('price_change_log','SELECT'),('price_change_log','INSERT'),
      ('expense_categories','INSERT')
    ) v(t, c) on v.t = p.tablename and v.c = p.cmd
    where p.schemaname = 'public'
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end
$drop$;

create policy "sellers can add products" on public.products
  for insert to authenticated with check (organization_id in (select public._seller_org_ids()));
create policy "managers can change products" on public.products
  for update to authenticated using (organization_id in (select public._manager_org_ids())) with check (organization_id in (select public._manager_org_ids()));
create policy "admins can delete products" on public.products
  for delete to authenticated using (organization_id in (select public._admin_org_ids()));
create policy "managers can add coupons" on public.coupons
  for insert to authenticated with check (organization_id in (select public._manager_org_ids()));
create policy "office can change customers" on public.customers
  for update to authenticated using (organization_id in (select public._office_org_ids())) with check (organization_id in (select public._office_org_ids()));
create policy "admins can delete customers" on public.customers
  for delete to authenticated using (organization_id in (select public._admin_org_ids()));
create policy "office can view suppliers" on public.suppliers
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can add suppliers" on public.suppliers
  for insert to authenticated with check (organization_id in (select public._office_org_ids()));
create policy "office can change suppliers" on public.suppliers
  for update to authenticated using (organization_id in (select public._office_org_ids())) with check (organization_id in (select public._office_org_ids()));
create policy "admins can delete suppliers" on public.suppliers
  for delete to authenticated using (organization_id in (select public._admin_org_ids()));
create policy "office can view purchase bills" on public.purchase_invoices
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can view supplier payments" on public.purchase_payments
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can view purchase returns" on public.debit_notes
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can view purchase bill items" on public.purchase_invoice_items
  for select to authenticated using (purchase_invoice_id in (select id from public.purchase_invoices where organization_id in (select public._office_org_ids())));
create policy "office can view purchase return items" on public.debit_note_items
  for select to authenticated using (debit_note_id in (select id from public.debit_notes where organization_id in (select public._office_org_ids())));
create policy "office can view purchase orders" on public.purchase_orders
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can add purchase orders" on public.purchase_orders
  for insert to authenticated with check (organization_id in (select public._office_org_ids()));
create policy "office can change purchase orders" on public.purchase_orders
  for update to authenticated using (organization_id in (select public._office_org_ids())) with check (organization_id in (select public._office_org_ids()));
create policy "office can view purchase order items" on public.purchase_order_items
  for select to authenticated using (purchase_order_id in (select id from public.purchase_orders where organization_id in (select public._office_org_ids())));
create policy "office can add purchase order items" on public.purchase_order_items
  for insert to authenticated with check (purchase_order_id in (select id from public.purchase_orders where organization_id in (select public._office_org_ids())));
create policy "office can view purchase attachments" on public.purchase_invoice_attachments
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can add purchase attachments" on public.purchase_invoice_attachments
  for insert to authenticated with check (organization_id in (select public._office_org_ids()));
create policy "office can delete purchase attachments" on public.purchase_invoice_attachments
  for delete to authenticated using (organization_id in (select public._office_org_ids()));
create policy "managers can change warehouses" on public.warehouses
  for update to authenticated using (organization_id in (select public._manager_org_ids())) with check (organization_id in (select public._manager_org_ids()));
create policy "admins can delete warehouses" on public.warehouses
  for delete to authenticated using (organization_id in (select public._admin_org_ids()));
create policy "office can view accounting failures" on public.accounting_failures
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "office can resolve accounting failures" on public.accounting_failures
  for update to authenticated using (organization_id in (select public._office_org_ids())) with check (organization_id in (select public._office_org_ids()));
create policy "office can view price changes" on public.price_change_log
  for select to authenticated using (organization_id in (select public._office_org_ids()));
create policy "managers can log price changes" on public.price_change_log
  for insert to authenticated with check (organization_id in (select public._manager_org_ids()));
create policy "office can add expense categories" on public.expense_categories
  for insert to authenticated with check (organization_id in (select public._office_org_ids()));
-- chart_of_accounts: no direct insert at all (the money functions create accounts themselves)

-- purchases, supplier payments and purchase returns can only be booked by office roles,
-- whichever function is used
create or replace function public._purchase_role_guard()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is not null and not exists (
    select 1 from org_members where organization_id = new.organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: your role cannot book purchases';
  end if;
  return new;
end;
$function$;
revoke execute on function public._purchase_role_guard() from public, anon, authenticated;
drop trigger if exists purchase_role_guard on public.purchase_invoices;
create trigger purchase_role_guard before insert on public.purchase_invoices for each row execute function public._purchase_role_guard();
drop trigger if exists purchase_role_guard on public.purchase_payments;
create trigger purchase_role_guard before insert on public.purchase_payments for each row execute function public._purchase_role_guard();
drop trigger if exists purchase_role_guard on public.debit_notes;
create trigger purchase_role_guard before insert on public.debit_notes for each row execute function public._purchase_role_guard();

-- dashboard totals
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_organization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tz text; v_today_start timestamptz; v_30 timestamptz := now() - interval '30 days'; r jsonb;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()
                 and role in ('owner', 'admin', 'manager', 'accountant')) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the dashboard';
  end if;

  v_tz := public._org_tz(p_organization_id);
  v_today_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;

  select jsonb_build_object(
    'todays_sales', coalesce((select sum(total) from sales_invoices
      where organization_id = p_organization_id and type = 'invoice' and created_at >= v_today_start), 0),
    'todays_orders', (select count(*) from sales_invoices
      where organization_id = p_organization_id and type = 'invoice' and created_at >= v_today_start),
    'total_revenue', round(
      coalesce((select sum(
          coalesce(taxable_value, subtotal - discount)
          - case when total > 0 then written_off * coalesce(taxable_value, subtotal - discount) / total else 0 end)
        from sales_invoices where organization_id = p_organization_id and type = 'invoice'), 0)
      - coalesce((select sum(total - tax_amount) from credit_notes where organization_id = p_organization_id), 0)),
    'inventory_value', coalesce((select sum(stock * purchase_price) from products
      where organization_id = p_organization_id), 0),
    'low_stock_count', (select count(*) from products
      where organization_id = p_organization_id and stock <= min_stock),
    'low_stock', coalesce((select jsonb_agg(x) from (
      select name, stock, min_stock from products
      where organization_id = p_organization_id and stock <= min_stock
      order by (stock - min_stock) limit 5) x), '[]'::jsonb),
    'customers_count', (select count(*) from customers where organization_id = p_organization_id),
    'suppliers_count', (select count(*) from suppliers where organization_id = p_organization_id),
    'customer_dues', coalesce((select sum(pending_amount) from customers where organization_id = p_organization_id), 0),
    'supplier_dues', coalesce((select sum(outstanding_amount) from suppliers where organization_id = p_organization_id), 0),
    'pending_repairs', (select count(*) from repair_tickets
      where organization_id = p_organization_id and status not in ('delivered', 'cancelled')),
    'top_product', (select jsonb_build_object('name', t.name, 'qty', t.qty) from (
      select p.name, sum(i.quantity) as qty
      from sales_invoice_items i
      join sales_invoices s on s.id = i.invoice_id
      join products p on p.id = i.product_id
      where s.organization_id = p_organization_id and s.type = 'invoice' and s.created_at >= v_30
      group by p.name order by qty desc limit 1) t)
  ) into r;

  return r;
end;
$function$;

commit;

-- Check: 30 rules in place, and 0 old "members can ..." rules left on the purchase tables
select
  (select count(*) from pg_policies where schemaname = 'public'
     and policyname ~ '^(office|managers|admins|sellers) can '
     and tablename in ('products','coupons','customers','suppliers','purchase_invoices','purchase_invoice_items','purchase_payments',
       'purchase_orders','purchase_order_items','purchase_invoice_attachments','debit_notes','debit_note_items','warehouses',
       'accounting_failures','price_change_log','expense_categories')) as new_rules,
  (select count(*) from pg_policies where schemaname = 'public' and policyname like 'members can%'
     and (tablename like 'purchase%' or tablename like 'debit_note%' or tablename = 'suppliers')) as old_rules_left;
