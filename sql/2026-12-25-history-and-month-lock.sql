-- =====================================================================
-- CycleFlow: activity history, month lock, and bills that keep their details (25 Dec 2026)
-- Run AFTER 2026-12-24-restore-backup.sql.
--
-- 1. BILLS KEEP THEIR DETAILS. Each bill now stores the customer's and shop's name, address
--    and GST number, and each item's name and HSN, as they were when it was made. Before,
--    editing a customer changed their old bills and old GST reports. Existing bills are
--    filled once with today's details. A mistake can still be corrected on purpose
--    (a tick box when editing), but only in months that are not locked.
-- 2. MONTH LOCK. After a month's GST is filed, lock it: nothing dated in it can be added,
--    changed or removed, by any screen or function. Payments on old bills still work, because
--    they are dated today. Owner or admin can lock; only the owner can unlock, with a reason.
-- 3. ACTIVITY HISTORY. Who changed a price, deleted something, changed pay or a role, gave a
--    repair discount, wrote off a due, adjusted stock, or locked a month. Nobody can edit it.
-- 4. PROFIT & LOSS: a write-off now counts on the day it was written off, not in the old month.
-- Safe to run more than once.
-- =====================================================================

begin;

-- ---------------------------------------------------------------- tables
alter table public.sales_invoices add column if not exists bill_to jsonb;
alter table public.sales_invoices add column if not exists bill_from jsonb;
alter table public.purchase_invoices add column if not exists bill_from jsonb;
alter table public.sales_invoice_items add column if not exists product_name text;
alter table public.sales_invoice_items add column if not exists product_sku text;
alter table public.sales_invoice_items add column if not exists hsn text;

create table if not exists public.period_locks (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  locked_through date not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.period_locks enable row level security;
drop policy if exists "members can view month lock" on public.period_locks;
create policy "members can view month lock" on public.period_locks
  for select to authenticated using (organization_id in (select public.user_org_ids()));
revoke all on table public.period_locks from anon, authenticated;
grant select on table public.period_locks to authenticated;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  at timestamptz not null default now(),
  user_id uuid,
  user_name text,
  action text not null,
  entity text not null,
  entity_name text,
  changes jsonb not null default '[]'::jsonb,
  note text
);
create index if not exists audit_log_org_at on public.audit_log (organization_id, id desc);
alter table public.audit_log enable row level security;
drop policy if exists "managers can view activity history" on public.audit_log;
create policy "managers can view activity history" on public.audit_log
  for select to authenticated using (organization_id in (select public._manager_org_ids()));
revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;

-- ---------------------------------------------------------------- 1. bills keep their details
create or replace function public._party_details(p_kind text, p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case p_kind
    when 'customer' then (select jsonb_build_object('name', name, 'phone', phone, 'address', address, 'gst', gst, 'state', state) from customers where id = p_id)
    when 'supplier' then (select jsonb_build_object('name', name, 'phone', phone, 'address', address, 'gst', gst, 'state', state) from suppliers where id = p_id)
    when 'shop' then (select jsonb_build_object('name', name, 'phone', phone, 'address', address, 'gst_number', gst_number, 'state', state) from organizations where id = p_id)
  end;
$function$;

create or replace function public._keep_bill_details()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- during a restore the saved details come from the backup
  if coalesce(current_setting('cycleflow.restoring', true), '') = 'on' then return new; end if;
  if tg_table_name = 'sales_invoices' then
    new.bill_to := public._party_details('customer', new.customer_id);
    new.bill_from := public._party_details('shop', new.organization_id);
  elsif tg_table_name = 'purchase_invoices' then
    new.bill_from := public._party_details('supplier', new.supplier_id);
  else
    select name, sku, hsn into new.product_name, new.product_sku, new.hsn from products where id = new.product_id;
  end if;
  return new;
end;
$function$;
drop trigger if exists keep_bill_details on public.sales_invoices;
create trigger keep_bill_details before insert on public.sales_invoices for each row execute function public._keep_bill_details();
drop trigger if exists keep_bill_details on public.purchase_invoices;
create trigger keep_bill_details before insert on public.purchase_invoices for each row execute function public._keep_bill_details();
drop trigger if exists keep_bill_details on public.sales_invoice_items;
create trigger keep_bill_details before insert on public.sales_invoice_items for each row execute function public._keep_bill_details();

-- fills only what is empty (existing bills, or an old backup)
create or replace function public._fill_bill_details(p_org uuid default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_before text := coalesce(current_setting('cycleflow.restoring', true), '');
begin
  perform set_config('cycleflow.restoring', 'on', true); -- filling an empty field is not a change to a bill
  update sales_invoices s set bill_to = public._party_details('customer', s.customer_id)
    where s.bill_to is null and s.customer_id is not null and (p_org is null or s.organization_id = p_org);
  update sales_invoices s set bill_from = public._party_details('shop', s.organization_id)
    where s.bill_from is null and (p_org is null or s.organization_id = p_org);
  update purchase_invoices p set bill_from = public._party_details('supplier', p.supplier_id)
    where p.bill_from is null and p.supplier_id is not null and (p_org is null or p.organization_id = p_org);
  update sales_invoice_items i set product_name = p.name, product_sku = p.sku, hsn = p.hsn
    from products p where p.id = i.product_id and i.product_name is null and (p_org is null or p.organization_id = p_org);
  perform set_config('cycleflow.restoring', v_before, true);
end;
$function$;
select public._fill_bill_details();

-- ---------------------------------------------------------------- 3. activity history
create or replace function public._log(p_org uuid, p_action text, p_entity text, p_name text, p_changes jsonb default '[]'::jsonb, p_note text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce(current_setting('cycleflow.restoring', true), '') = 'on' then return; end if;
  if not exists (select 1 from organizations where id = p_org) then return; end if; -- the whole shop is being deleted
  insert into audit_log (organization_id, user_id, user_name, action, entity, entity_name, changes, note)
  values (p_org, auth.uid(),
    (select coalesce(nullif(btrim(full_name), ''), email) from org_members where organization_id = p_org and user_id = auth.uid()),
    p_action, p_entity, left(p_name, 200), coalesce(p_changes, '[]'::jsonb), left(p_note, 300));
end;
$function$;

-- arguments: entity, column that names it, then the columns to watch
create or replace function public._audit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare o jsonb; n jsonb; r jsonb; v_changes jsonb := '[]'::jsonb; c text; v_org uuid; v_name text; v_from text; v_to text;
begin
  o := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  n := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  r := case when tg_op = 'DELETE' then o else n end;
  for i in 2 .. tg_nargs - 1 loop
    c := tg_argv[i]; v_from := o->>c; v_to := n->>c;
    if v_from is distinct from v_to and not (coalesce(v_from, '') = '' and coalesce(v_to, '') = '') then
      if c in ('bank_account_number', 'pan') then -- never the full number
        v_from := case when v_from is null then null else '...' || right(v_from, 4) end; v_to := case when v_to is null then null else '...' || right(v_to, 4) end;
      end if;
      v_changes := v_changes || jsonb_build_object('field', c, 'from', v_from, 'to', v_to);
    end if;
  end loop;
  if tg_op = 'UPDATE' and v_changes = '[]'::jsonb then return null; end if;
  v_org := coalesce(r->>'organization_id', r->>'id')::uuid;
  v_name := case tg_argv[1]
    when 'employee_id' then (select name from employees where id = (r->>'employee_id')::uuid)
    when 'product_id' then (select name from products where id = (r->>'product_id')::uuid)
    else r->>tg_argv[1] end;
  perform public._log(v_org, case tg_op when 'INSERT' then 'added' when 'DELETE' then 'deleted' else 'changed' end, tg_argv[0], v_name, v_changes,
    case when tg_argv[0] = 'stock' then r->>'notes' end);
  return null;
end;
$function$;

drop trigger if exists audit on public.products;
create trigger audit after update or delete on public.products for each row execute function public._audit('product', 'name', 'name', 'sku', 'barcode', 'hsn', 'gst_rate', 'purchase_price', 'selling_price', 'mrp', 'dealer_price', 'status');
drop trigger if exists audit on public.customers;
create trigger audit after update or delete on public.customers for each row execute function public._audit('customer', 'name', 'name', 'phone', 'gst', 'state', 'address', 'credit_limit', 'pricing_tier');
drop trigger if exists audit on public.suppliers;
create trigger audit after update or delete on public.suppliers for each row execute function public._audit('supplier', 'name', 'name', 'phone', 'gst', 'state', 'address', 'bank_account_number', 'bank_ifsc');
drop trigger if exists audit on public.employees;
create trigger audit after insert or update or delete on public.employees for each row execute function public._audit('employee', 'name', 'name', 'designation', 'status');
drop trigger if exists audit on public.employee_pay;
create trigger audit after insert or update on public.employee_pay for each row execute function public._audit('employee pay', 'employee_id', 'pay_type', 'pay_rate');
drop trigger if exists audit on public.org_members;
create trigger audit after update on public.org_members for each row execute function public._audit('team member', 'full_name', 'role');
drop trigger if exists audit on public.organizations;
create trigger audit after update on public.organizations for each row execute function public._audit('shop settings', 'name', 'name', 'gst_number', 'state', 'address', 'city', 'phone', 'email', 'invoice_prefix', 'auto_backup_enabled');
drop trigger if exists audit on public.coupons;
create trigger audit after insert or update or delete on public.coupons for each row execute function public._audit('coupon', 'code', 'discount_type', 'discount_value', 'active');
drop trigger if exists audit on public.warehouses;
create trigger audit after update or delete on public.warehouses for each row execute function public._audit('warehouse', 'name', 'name');
drop trigger if exists audit on public.repair_tickets;
create trigger audit after update on public.repair_tickets for each row execute function public._audit('repair', 'problem', 'discount', 'tax_percent');
drop trigger if exists audit on public.opening_balances;
create trigger audit after update on public.opening_balances for each row execute function public._audit('opening balances', 'as_on', 'as_on', 'cash', 'bank', 'stock_value');
drop trigger if exists audit on public.stock_ledger;
create trigger audit after insert on public.stock_ledger for each row when (new.type in ('damaged', 'lost', 'found', 'correction', 'restock'))
  execute function public._audit('stock', 'product_id', 'type', 'quantity');
drop trigger if exists audit on public.sales_invoices;
create trigger audit after update of written_off, bill_to on public.sales_invoices for each row when (new.type in ('invoice', 'opening'))
  execute function public._audit('bill', 'invoice_number', 'written_off');

create or replace function public._audit_cancelled_payment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform public._log(new.organization_id, 'cancelled', new.kind || ' payment', (select name from employees where id = new.employee_id),
    jsonb_build_array(jsonb_build_object('field', 'amount', 'from', new.amount, 'to', null)), new.cancel_reason);
  return null;
end;
$function$;
drop trigger if exists audit_cancel on public.employee_payments;
create trigger audit_cancel after update of cancelled_at on public.employee_payments for each row
  when (old.cancelled_at is null and new.cancelled_at is not null) execute function public._audit_cancelled_payment();

-- ---------------------------------------------------------------- 2. month lock
create or replace function public._month_lock_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare o jsonb; n jsonb; v_org uuid; v_lock date; v_tz text; v_free text[]; v_od date; v_nd date; v_parent uuid;
begin
  if coalesce(current_setting('cycleflow.restoring', true), '') = 'on' then return coalesce(new, old); end if;
  o := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  n := case when tg_op = 'DELETE' then null else to_jsonb(new) end;

  -- lines and items follow the date of the record they belong to
  if tg_table_name = 'journal_entry_lines' then
    select organization_id, entry_date, entry_date into v_org, v_od, v_nd from journal_entries where id = (coalesce(o, n)->>'journal_entry_id')::uuid;
    v_free := array['reconciled'];
  elsif tg_table_name in ('sales_invoice_items', 'purchase_invoice_items', 'credit_note_items', 'debit_note_items') then
    if tg_table_name = 'sales_invoice_items' then
      select organization_id, created_at at time zone public._org_tz(organization_id) into v_org, v_od from sales_invoices where id = (coalesce(o, n)->>'invoice_id')::uuid and type = 'invoice';
    elsif tg_table_name = 'purchase_invoice_items' then
      select organization_id, coalesce(bill_date, (created_at at time zone public._org_tz(organization_id))::date) into v_org, v_od from purchase_invoices where id = (coalesce(o, n)->>'purchase_invoice_id')::uuid;
    elsif tg_table_name = 'credit_note_items' then
      select organization_id, created_at at time zone public._org_tz(organization_id) into v_org, v_od from credit_notes where id = (coalesce(o, n)->>'credit_note_id')::uuid;
    else
      select organization_id, created_at at time zone public._org_tz(organization_id) into v_org, v_od from debit_notes where id = (coalesce(o, n)->>'debit_note_id')::uuid;
    end if;
    v_nd := v_od;
  else
    v_org := (coalesce(o, n)->>'organization_id')::uuid;
    v_tz := public._org_tz(v_org);
    if tg_table_name = 'journal_entries' then
      v_od := (o->>'entry_date')::date; v_nd := (n->>'entry_date')::date;
    elsif tg_table_name = 'expenses' then
      v_od := (o->>'expense_date')::date; v_nd := (n->>'expense_date')::date;
    elsif tg_table_name = 'employee_payments' then
      v_od := (o->>'pay_date')::date; v_nd := (n->>'pay_date')::date;
      v_free := array['cut_by']; -- an old advance is cut from a later salary
    else
      if tg_table_name = 'sales_invoices' and coalesce(o->>'type', n->>'type') not in ('invoice', 'opening') then return coalesce(new, old); end if;
      v_od := coalesce((o->>'bill_date')::date, ((o->>'created_at')::timestamptz at time zone v_tz)::date);
      v_nd := coalesce((n->>'bill_date')::date, ((n->>'created_at')::timestamptz at time zone v_tz)::date);
      v_free := array['amount_paid', 'amount_due', 'written_off', 'status']; -- a payment or write-off on an old bill is dated today
    end if;
  end if;

  select locked_through into v_lock from period_locks where organization_id = v_org;
  if v_lock is null or not (coalesce(v_od <= v_lock, false) or coalesce(v_nd <= v_lock, false)) then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and (o - coalesce(v_free, '{}'::text[])) = (n - coalesce(v_free, '{}'::text[])) then return new; end if;
  raise exception 'month_locked: the books are locked up to %', to_char(v_lock, 'DD Mon YYYY');
end;
$function$;

do $trg$
declare t text;
begin
  foreach t in array array['journal_entries', 'journal_entry_lines', 'expenses', 'employee_payments', 'sales_invoices', 'sales_invoice_items', 'sales_payments',
    'credit_notes', 'credit_note_items', 'purchase_invoices', 'purchase_invoice_items', 'purchase_payments', 'debit_notes', 'debit_note_items'] loop
    execute format('drop trigger if exists month_lock_guard on public.%I', t);
    execute format('create trigger month_lock_guard before insert or update or delete on public.%I for each row execute function public._month_lock_guard()', t);
  end loop;
end
$trg$;

-- p_through = last day of the last locked month, or null to unlock everything
create or replace function public.set_month_lock(p_organization_id uuid, p_through date, p_reason text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_role text; v_old date; v_today date;
begin
  select role::text into v_role from org_members where organization_id = p_organization_id and user_id = auth.uid();
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_authorized: only the owner or an admin can lock a month';
  end if;
  perform 1 from organizations where id = p_organization_id for update;
  select locked_through into v_old from period_locks where organization_id = p_organization_id;
  v_today := (now() at time zone public._org_tz(p_organization_id))::date;
  if p_through is not null and (p_through <> (date_trunc('month', p_through) + interval '1 month - 1 day')::date or p_through >= date_trunc('month', v_today)::date) then
    raise exception 'lock_month: only a finished month can be locked';
  end if;
  if p_through is not distinct from v_old then return; end if;
  if v_old is not null and (p_through is null or p_through < v_old) then
    if v_role <> 'owner' then raise exception 'not_authorized: only the owner can unlock a month'; end if;
    if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_needed: write why the month is unlocked'; end if;
  end if;
  if p_through is null then
    delete from period_locks where organization_id = p_organization_id;
  else
    insert into period_locks (organization_id, locked_through, updated_by, updated_at) values (p_organization_id, p_through, auth.uid(), now())
    on conflict (organization_id) do update set locked_through = excluded.locked_through, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform public._log(p_organization_id, case when v_old is null or p_through > v_old then 'locked' else 'unlocked' end, 'month lock', null,
    jsonb_build_array(jsonb_build_object('field', 'locked up to', 'from', v_old, 'to', p_through)), nullif(btrim(coalesce(p_reason, '')), ''));
end;
$function$;

-- correct the saved details on bills already made, only in months that are not locked
create or replace function public.apply_details_to_bills(p_kind text, p_id uuid)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_org uuid; v_lock date; v_tz text; v_name text; v_n int := 0; v_new jsonb;
begin
  if p_kind = 'customer' then select organization_id, name into v_org, v_name from customers where id = p_id;
  elsif p_kind = 'supplier' then select organization_id, name into v_org, v_name from suppliers where id = p_id;
  elsif p_kind = 'product' then select organization_id, name into v_org, v_name from products where id = p_id;
  end if;
  if v_org is null then raise exception 'not_found: record not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org and user_id = auth.uid()
       and (role in ('owner', 'admin', 'manager') or (role = 'accountant' and p_kind <> 'product'))) then
    raise exception 'not_authorized: your role cannot correct bills';
  end if;
  select locked_through into v_lock from period_locks where organization_id = v_org;
  v_lock := coalesce(v_lock, date '0001-01-01'); v_tz := public._org_tz(v_org);
  if p_kind in ('customer', 'supplier') then v_new := public._party_details(p_kind, p_id); end if;
  if p_kind = 'customer' then
    update sales_invoices set bill_to = v_new where organization_id = v_org and customer_id = p_id and bill_to is distinct from v_new
      and (created_at at time zone v_tz)::date > v_lock;
  elsif p_kind = 'supplier' then
    update purchase_invoices set bill_from = v_new where organization_id = v_org and supplier_id = p_id and bill_from is distinct from v_new
      and coalesce(bill_date, (created_at at time zone v_tz)::date) > v_lock;
  else
    update sales_invoice_items i set product_name = p.name, product_sku = p.sku, hsn = p.hsn from products p, sales_invoices s
      where p.id = p_id and i.product_id = p.id and s.id = i.invoice_id and s.organization_id = v_org and (s.created_at at time zone v_tz)::date > v_lock
        and (i.product_name, i.product_sku, i.hsn) is distinct from (p.name, p.sku, p.hsn);
  end if;
  get diagnostics v_n = row_count;
  if v_n > 0 then perform public._log(v_org, 'corrected', p_kind || ' details on bills', v_name, jsonb_build_array(jsonb_build_object('field', 'bills', 'from', null, 'to', v_n))); end if;
  return v_n;
end;
$function$;

-- ---------------------------------------------------------------- reports and restore
CREATE OR REPLACE FUNCTION public.get_gst_report(p_organization_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tz text; r jsonb;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the GST report';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'invalid_request: choose a start and an end date';
  end if;
  v_tz := public._org_tz(p_organization_id);

  with inv as (
    select s.id, s.invoice_number as number, (s.created_at at time zone v_tz)::date as date,
           coalesce(s.is_inter_state, false) as inter,
           coalesce(s.taxable_value, s.subtotal - s.discount) as taxable, coalesce(s.tax, 0) as tax, s.total,
           case when s.bill_to is null then c.name else s.bill_to->>'name' end as customer,
           nullif(trim(case when s.bill_to is null then c.gst else s.bill_to->>'gst' end), '') as gstin
    from sales_invoices s left join customers c on c.id = s.customer_id
    where s.organization_id = p_organization_id and s.type = 'invoice'
      and (s.created_at at time zone v_tz)::date between p_from and p_to
  ), cn as (
    select c.id, c.credit_note_number as number, (c.created_at at time zone v_tz)::date as date,
           s.invoice_number as invoice_number, coalesce(s.is_inter_state, false) as inter,
           c.total - coalesce(c.tax_amount, 0) as taxable, coalesce(c.tax_amount, 0) as tax, c.total,
           case when s.bill_to is null then cu.name else s.bill_to->>'name' end as customer,
           nullif(trim(case when s.bill_to is null then cu.gst else s.bill_to->>'gst' end), '') as gstin
    from credit_notes c
    join sales_invoices s on s.id = c.sales_invoice_id
    left join customers cu on cu.id = c.customer_id
    where c.organization_id = p_organization_id
      and (c.created_at at time zone v_tz)::date between p_from and p_to
  ), pur as (
    select p.id, p.invoice_number as number,
           coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) as date,
           coalesce(p.is_inter_state, false) as inter, p.subtotal - coalesce(p.discount, 0) as taxable,
           coalesce(p.tax, 0) as tax, case when p.bill_from is null then su.name else p.bill_from->>'name' end as supplier,
           nullif(trim(case when p.bill_from is null then su.gst else p.bill_from->>'gst' end), '') as gstin
    from purchase_invoices p left join suppliers su on su.id = p.supplier_id
    where not p.is_opening and p.organization_id = p_organization_id
      and coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) between p_from and p_to
  ), dn as (
    select d.id, d.debit_note_number as number, (d.created_at at time zone v_tz)::date as date,
           p.invoice_number as purchase_number, nullif(trim(p.supplier_invoice_number), '') as supplier_bill,
           coalesce(p.is_inter_state, false) as inter,
           d.total - coalesce(d.tax_amount, 0) as taxable, coalesce(d.tax_amount, 0) as tax, d.total,
           case when p.bill_from is null then su.name else p.bill_from->>'name' end as supplier,
           nullif(trim(case when p.bill_from is null then su.gst else p.bill_from->>'gst' end), '') as gstin
    from debit_notes d
    join purchase_invoices p on p.id = d.purchase_invoice_id
    left join suppliers su on su.id = d.supplier_id
    where d.organization_id = p_organization_id
      and (d.created_at at time zone v_tz)::date between p_from and p_to
  )
  select jsonb_build_object(
    'sales', jsonb_build_object(
      'intra', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where not inter),
      'inter', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where inter),
      'b2c',   (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where gstin is null),
      'b2b',   coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'customer', customer, 'gstin', gstin,
                           'inter', inter, 'taxable', taxable, 'tax', tax, 'total', total) order by date, number) from inv where gstin is not null), '[]'::jsonb)
    ),
    'returns', jsonb_build_object(
      'intra', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from cn where not inter),
      'inter', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from cn where inter),
      'list',  coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'invoice_number', invoice_number,
                           'customer', customer, 'gstin', gstin, 'inter', inter, 'taxable', taxable, 'tax', tax, 'total', total) order by date, number) from cn), '[]'::jsonb)
    ),
    'hsn', coalesce((select jsonb_agg(h order by h.hsn) from (
        select coalesce(nullif(trim(case when i.product_name is null then p.hsn else i.hsn end), ''), 'N/A') as hsn, sum(i.quantity) as qty,
               sum(coalesce(i.taxable_amount, i.total)) as taxable
        from sales_invoice_items i
        join sales_invoices s on s.id = i.invoice_id
        left join products p on p.id = i.product_id
        where s.organization_id = p_organization_id and s.type = 'invoice'
          and (s.created_at at time zone v_tz)::date between p_from and p_to
        group by coalesce(nullif(trim(case when i.product_name is null then p.hsn else i.hsn end), ''), 'N/A')) h), '[]'::jsonb),
    'purchases', jsonb_build_object(
      'intra_tax', (select coalesce(sum(tax), 0) from pur where not inter),
      'inter_tax', (select coalesce(sum(tax), 0) from pur where inter),
      'list', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'supplier', supplier, 'gstin', gstin,
                         'inter', inter, 'taxable', taxable, 'tax', tax) order by date, number) from pur), '[]'::jsonb)
    ),
    'purchase_returns', jsonb_build_object(
      'intra_tax', (select coalesce(sum(tax), 0) from dn where not inter),
      'inter_tax', (select coalesce(sum(tax), 0) from dn where inter),
      'list', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'purchase_number', purchase_number,
                         'supplier_bill', supplier_bill, 'supplier', supplier, 'gstin', gstin, 'inter', inter,
                         'taxable', taxable, 'tax', tax, 'total', total) order by date, number) from dn), '[]'::jsonb)
    )
  ) into r;

  return r;
end;
$function$;
grant execute on function public.get_gst_report(uuid, date, date) to authenticated;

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
           -- a very old write-off with no accounting entry of its own counts in the month of the bill
           - case when total > 0 and written_off > 0 and not exists (
                 select 1 from journal_entries w where w.organization_id = p_organization_id
                   and w.reference_type = 'sales_invoice_writeoff' and w.reference_id = sales_invoices.id)
               then written_off * coalesce(taxable_value, subtotal - discount) / total else 0 end), 0)
  into v_invoices, v_sales
  from sales_invoices
  where organization_id = p_organization_id and type = 'invoice' and created_at >= v_start and created_at < v_end;

  -- a write-off counts on the day it was written off, so a finished month never changes
  v_sales := v_sales - coalesce((
    select sum(l.debit - l.credit) from journal_entry_lines l
    join journal_entries w on w.id = l.journal_entry_id
    join chart_of_accounts a on a.id = l.account_id
    where w.organization_id = p_organization_id and w.reference_type = 'sales_invoice_writeoff' and a.code = '4000'
      and w.entry_date >= coalesce(p_from, date '0001-01-01') and w.entry_date <= coalesce(p_to, date '9999-12-31')), 0);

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

create or replace function public._restore_tables()
returns text[]
language sql
immutable
as $function$
  select array[
    'warehouses', 'chart_of_accounts', 'expense_categories', 'products', 'customers', 'suppliers', 'employees',
    'employee_pay', 'employee_attendance', 'coupons', 'leads', 'customer_communications', 'price_change_log',
    'repair_tickets', 'repair_parts', 'repair_status_logs',
    'sales_invoices', 'sales_invoice_items', 'sales_payments', 'credit_notes', 'credit_note_items',
    'purchase_orders', 'purchase_order_items', 'purchase_invoices', 'purchase_invoice_items', 'purchase_payments',
    'debit_notes', 'debit_note_items', 'expenses', 'employee_payments',
    'warehouse_stock', 'stock_ledger', 'journal_entries', 'journal_entry_lines', 'opening_balances', 'period_locks'];
$function$;

create or replace function public.finish_restore(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
set statement_timeout to '140s'
as $function$
declare
  j restore_jobs%rowtype; t text; c record; v_cols text; v_exprs text; v_val text; v_n int; v_expected int;
  v_counts jsonb := '{}'::jsonb; o jsonb; v_diff numeric;
begin
  select * into j from restore_jobs where id = p_job_id and created_by = auth.uid() for update;
  if j.id is null then raise exception 'not_found: this restore was not found, start again'; end if;
  perform 1 from organizations where id = j.organization_id for update;
  perform public._restore_check(j.organization_id);
  if not exists (select 1 from restore_rows where job_id = j.id and tbl = 'organizations') then
    raise exception 'restore_bad_file: the Shop sheet is missing, so this is not a full backup';
  end if;

  -- tells the triggers to keep saved amounts exactly as they are in the backup (this transaction only)
  perform set_config('cycleflow.restoring', 'on', true);

  insert into restore_ids (job_id, old_id)
  select distinct j.id, (data->>'id')::uuid from restore_rows
  where job_id = j.id and tbl <> 'organizations' and data->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  on conflict do nothing;

  -- things a new shop may have made by itself
  delete from warehouses where organization_id = j.organization_id;
  delete from chart_of_accounts where organization_id = j.organization_id;
  delete from expense_categories where organization_id = j.organization_id;
  delete from opening_balances where organization_id = j.organization_id;

  foreach t in array public._restore_tables() loop
    select count(*) into v_expected from restore_rows where job_id = j.id and tbl = t;
    continue when v_expected = 0;
    v_cols := ''; v_exprs := '';
    for c in
      select a.attname as col, format_type(a.atttypid, a.atttypmod) as typ, a.attnotnull as nn, pg_get_expr(d.adbin, d.adrelid) as def,
             exists (select 1 from pg_constraint k where k.conrelid = a.attrelid and k.contype = 'f'
                       and a.attnum = any (k.conkey) and k.confrelid = 'auth.users'::regclass)
               or a.attname in ('created_by', 'updated_by', 'marked_by', 'cancelled_by', 'changed_by', 'uploaded_by') as is_user
      from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
        and (a.attname = 'organization_id' or exists (select 1 from restore_rows r where r.job_id = j.id and r.tbl = t and r.data ? a.attname))
      order by a.attnum
    loop
      if c.col = 'organization_id' then v_val := quote_literal(j.organization_id) || '::uuid';
      elsif c.is_user then v_val := case when c.nn then quote_literal(auth.uid()) || '::uuid' else 'null::uuid' end;
      elsif c.typ = 'uuid' then
        v_val := format('(select m.new_id from restore_ids m where m.job_id = %L and m.old_id = nullif(r.data->>%L, '''')::uuid)', j.id, c.col);
      elsif c.typ = 'text' then
        v_val := format('case when r.data->>%1$L ~ ''[0-9a-f]{8}-[0-9a-f]{4}-'' then public._restore_text(%2$L, r.data->>%1$L) else r.data->>%1$L end', c.col, j.id);
        if c.nn then v_val := format('coalesce(%s, %s)', v_val, coalesce(c.def, '''''')); end if;
      else
        v_val := format('nullif(r.data->>%L, '''')::%s', c.col, c.typ);
        if c.nn and c.def is not null then v_val := format('coalesce(%s, %s)', v_val, c.def); end if;
      end if;
      v_cols := v_cols || case when v_cols = '' then '' else ', ' end || quote_ident(c.col);
      v_exprs := v_exprs || case when v_exprs = '' then '' else ', ' end || v_val;
    end loop;
    begin
      execute format('insert into public.%I (%s) select %s from public.restore_rows r where r.job_id = %L and r.tbl = %L order by r.id', t, v_cols, v_exprs, j.id, t);
      get diagnostics v_n = row_count;
    exception when others then
      raise exception 'restore_failed: sheet % could not be loaded (%)', t, sqlerrm;
    end;
    v_counts := v_counts || jsonb_build_object(t, v_n);
  end loop;

  -- repairs from a backup made before 24 Dec 2026 had GST added on top
  if not exists (select 1 from restore_rows where job_id = j.id and tbl = 'repair_tickets' and data ? 'price_mode') then
    update repair_tickets set price_mode = 'exclusive' where organization_id = j.organization_id;
  end if;

  -- shop details (the owner and the shop's own id stay as they are)
  select data into o from restore_rows where job_id = j.id and tbl = 'organizations' order by id limit 1;
  update organizations set
    name = coalesce(nullif(o->>'name', ''), name), owner_name = coalesce(o->>'owner_name', owner_name), email = coalesce(o->>'email', email),
    phone = coalesce(o->>'phone', phone), gst_number = coalesce(o->>'gst_number', gst_number), address = coalesce(o->>'address', address),
    city = coalesce(o->>'city', city), state = coalesce(o->>'state', state), pincode = coalesce(o->>'pincode', pincode),
    currency = coalesce(nullif(o->>'currency', ''), currency), timezone = coalesce(nullif(o->>'timezone', ''), timezone),
    invoice_prefix = coalesce(nullif(o->>'invoice_prefix', ''), invoice_prefix), invoice_footer_text = coalesce(o->>'invoice_footer_text', invoice_footer_text)
  where id = j.organization_id;

  -- a backup made before 25 Dec 2026 has no saved names on its bills: use today's
  perform public._fill_bill_details(j.organization_id);

  -- numbering continues after the highest number used, or the saved counter if that is higher
  delete from invoice_counters where organization_id = j.organization_id;
  insert into invoice_counters (organization_id, counter_type, next_value)
  select j.organization_id, x.ct, max(x.nv) from (
    select data->>'counter_type' as ct, (data->>'next_value')::bigint as nv from restore_rows where job_id = j.id and tbl = 'invoice_counters'
    union all select case s.type when 'invoice' then 'sales_invoice' else s.type end, coalesce(substring(s.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from sales_invoices s where s.organization_id = j.organization_id and s.type <> 'opening'
    union all select case when p.is_opening then 'opening_due' else 'purchase_invoice' end, coalesce(substring(p.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from purchase_invoices p where p.organization_id = j.organization_id
    union all select 'opening_due', coalesce(substring(s.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from sales_invoices s where s.organization_id = j.organization_id and s.type = 'opening'
    union all select 'purchase_order', coalesce(substring(p.po_number from '-(\d{1,9})$')::bigint, 0) + 1 from purchase_orders p where p.organization_id = j.organization_id
    union all select 'credit_note', coalesce(substring(n.credit_note_number from '-(\d{1,9})$')::bigint, 0) + 1 from credit_notes n where n.organization_id = j.organization_id
    union all select 'debit_note', coalesce(substring(n.debit_note_number from '-(\d{1,9})$')::bigint, 0) + 1 from debit_notes n where n.organization_id = j.organization_id
  ) x where x.ct is not null and x.nv is not null group by x.ct;

  delete from barcode_counters where organization_id = j.organization_id;
  insert into barcode_counters (organization_id, last_value)
  select j.organization_id, greatest(
    coalesce((select max((data->>'last_value')::bigint) from restore_rows where job_id = j.id and tbl = 'barcode_counters'), 0),
    coalesce((select max(substring(barcode from 2 for 11)::bigint) from products
              where organization_id = j.organization_id and barcode ~ '^20[0-9]{11}$'), 0));

  select coalesce(sum(l.debit) - sum(l.credit), 0) into v_diff
  from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id where e.organization_id = j.organization_id;

  perform set_config('cycleflow.restoring', '', true);
  delete from restore_jobs where id = j.id;
  return jsonb_build_object('counts', v_counts, 'books_difference', round(v_diff, 2));
end;
$function$;
grant execute on function public.finish_restore(uuid) to authenticated;

revoke execute on function public._party_details(text, uuid), public._keep_bill_details(), public._fill_bill_details(uuid), public._audit(), public._audit_cancelled_payment(),
  public._log(uuid, text, text, text, jsonb, text), public._month_lock_guard(), public._restore_tables() from public, anon, authenticated;
revoke execute on function public.set_month_lock(uuid, date, text), public.apply_details_to_bills(text, uuid) from public, anon;
grant execute on function public.set_month_lock(uuid, date, text), public.apply_details_to_bills(text, uuid) to authenticated;

commit;

-- Check: lock_guards = 14, history_ready = 13, bills_without_details = 0
select (select count(*) from pg_trigger where tgname = 'month_lock_guard') as lock_guards,
       (select count(*) from pg_trigger where tgname = 'audit') as history_ready,
       (select count(*) from sales_invoices where bill_from is null or (customer_id is not null and bill_to is null))
         + (select count(*) from sales_invoice_items where product_name is null) as bills_without_details;
