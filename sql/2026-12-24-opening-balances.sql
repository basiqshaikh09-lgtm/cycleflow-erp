-- =====================================================================
-- CycleFlow: opening balances for a shop that is already running (24 Dec 2026)
-- Run AFTER 2026-12-24-employee-limits.sql.
--
-- Settings -> Opening Balances lets the owner or an admin enter, as on one date:
--   cash in hand, bank balance, value of stock, what each customer already owes,
--   and what the shop already owes each supplier.
-- The other side of every entry is Owner's Equity (3000), so the books stay equal.
-- * They are NOT sales or purchases: GST, Profit & Loss and the sales/purchase
--   lists for Tally do not include them.
-- * Old dues get a number like OB-202612-00001 and are collected or paid with the
--   normal Record Payment screens.
-- * Saving again posts only the difference. A wrong due can be removed until a
--   payment has been recorded on it.
-- Also fixes the date of entries saved between midnight and 5:30 AM.
-- Safe to run more than once. No balance is entered by this file itself.
-- =====================================================================

begin;

alter table public.purchase_invoices add column if not exists is_opening boolean not null default false;

create table if not exists public.opening_balances (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  as_on date not null,
  cash numeric(14,2) not null default 0,
  bank numeric(14,2) not null default 0,
  stock_value numeric(14,2) not null default 0,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.opening_balances enable row level security;
drop policy if exists "office can view opening balances" on public.opening_balances;
create policy "office can view opening balances" on public.opening_balances
  for select to authenticated using (organization_id in (select public._office_org_ids()));
revoke all on table public.opening_balances from anon, authenticated;
grant select on table public.opening_balances to authenticated;

-- one opening due per customer / supplier
create unique index if not exists idx_opening_due_customer on public.sales_invoices (organization_id, customer_id) where type = 'opening';
create unique index if not exists idx_opening_due_supplier on public.purchase_invoices (organization_id, supplier_id) where is_opening;

-- Fix: entries were dated by the database clock (UTC), so anything saved between
-- midnight and 5:30 AM Indian time landed on the previous day in the Cash Book.
-- Now the shop's own date is used. (Same function as before otherwise.)
CREATE OR REPLACE FUNCTION public._post_journal(p_org uuid, p_description text, p_reference_type text, p_reference_id uuid, p_lines jsonb, p_dedupe_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_entry uuid; v_existing uuid; v_line jsonb; v_debit numeric := 0; v_credit numeric := 0;
begin
  if p_dedupe_key is not null then
    select id into v_existing from journal_entries
    where organization_id = p_org and dedupe_key = p_dedupe_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    if coalesce((v_line->>'debit')::numeric, 0) < 0 or coalesce((v_line->>'credit')::numeric, 0) < 0 then
      raise exception 'invalid_amount: accounting amounts cannot be negative';
    end if;
    v_debit := v_debit + coalesce((v_line->>'debit')::numeric, 0);
    v_credit := v_credit + coalesce((v_line->>'credit')::numeric, 0);
  end loop;

  if abs(v_debit - v_credit) > 0.01 then
    raise exception 'unbalanced_entry: debits and credits do not match';
  end if;

  insert into journal_entries (organization_id, description, reference_type, reference_id, dedupe_key, created_by, entry_date)
  values (p_org, p_description, p_reference_type, p_reference_id, p_dedupe_key, auth.uid(), (now() at time zone public._org_tz(p_org))::date)
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    if coalesce((v_line->>'debit')::numeric, 0) = 0 and coalesce((v_line->>'credit')::numeric, 0) = 0 then
      continue;
    end if;
    insert into journal_entry_lines (journal_entry_id, account_id, debit, credit)
    values (
      v_entry,
      public._ensure_account(p_org, v_line->>'account_code'),
      coalesce((v_line->>'debit')::numeric, 0),
      coalesce((v_line->>'credit')::numeric, 0)
    );
  end loop;

  return v_entry;
end;
$function$;
revoke execute on function public._post_journal(uuid, text, text, uuid, jsonb, text) from public, anon, authenticated;

-- the row for this shop, locked (made on first use, dated the day the shop was created)
create or replace function public._opening_row(p_org uuid)
returns public.opening_balances
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v opening_balances%rowtype;
begin
  if not public.is_org_admin(p_org) then
    raise exception 'not_authorized: only the owner or an admin can set opening balances';
  end if;
  insert into opening_balances (organization_id, as_on)
  select id, (coalesce(created_at, now()) at time zone public._org_tz(id))::date from organizations where id = p_org
  on conflict (organization_id) do nothing;
  select * into v from opening_balances where organization_id = p_org for update;
  return v;
end;
$function$;
revoke execute on function public._opening_row(uuid) from public, anon, authenticated;

-- entry: p_amount > 0 means Dr account / Cr equity; < 0 the other way round
create or replace function public._post_opening(p_org uuid, p_code text, p_amount numeric, p_desc text, p_ref uuid, p_key text, p_date date)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_entry uuid;
begin
  if p_amount = 0 then return; end if;
  v_entry := public._post_journal(p_org, p_desc, 'opening_balance', p_ref,
    jsonb_build_array(
      jsonb_build_object('account_code', p_code, 'debit', greatest(p_amount, 0), 'credit', greatest(-p_amount, 0)),
      jsonb_build_object('account_code', '3000', 'debit', greatest(-p_amount, 0), 'credit', greatest(p_amount, 0))),
    p_key);
  update journal_entries set entry_date = p_date where id = v_entry;
  -- an opening balance is not a line on the bank statement, so it doesn't wait in Bank Reconciliation
  update journal_entry_lines l set reconciled = true from chart_of_accounts a
  where l.journal_entry_id = v_entry and a.id = l.account_id and a.code = '1010';
end;
$function$;
revoke execute on function public._post_opening(uuid, text, numeric, text, uuid, text, date) from public, anon, authenticated;

create or replace function public.save_opening_balances(p_organization_id uuid, p_as_on date, p_cash numeric, p_bank numeric, p_stock_value numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v opening_balances%rowtype; v_tz text;
  v_cash numeric := round(coalesce(p_cash, 0), 2); v_bank numeric := round(coalesce(p_bank, 0), 2); v_stock numeric := round(coalesce(p_stock_value, 0), 2);
begin
  v := public._opening_row(p_organization_id);
  v_tz := public._org_tz(p_organization_id);
  if p_as_on is null or p_as_on < date '2000-01-01' or p_as_on > (now() at time zone v_tz)::date then
    raise exception 'opening_date: choose a date that is not in the future';
  end if;
  if v_cash < 0 or v_stock < 0 or abs(v_bank) > 10000000000 or v_cash > 10000000000 or v_stock > 10000000000 then
    raise exception 'invalid_amount: cash and stock cannot be negative';
  end if;

  perform public._post_opening(p_organization_id, '1000', v_cash - v.cash, 'Opening balance: cash', null, 'opening:' || gen_random_uuid()::text, p_as_on);
  perform public._post_opening(p_organization_id, '1010', v_bank - v.bank, 'Opening balance: bank', null, 'opening:' || gen_random_uuid()::text, p_as_on);
  perform public._post_opening(p_organization_id, '1200', v_stock - v.stock_value, 'Opening balance: stock', null, 'opening:' || gen_random_uuid()::text, p_as_on);

  update opening_balances
    set as_on = p_as_on, cash = v_cash, bank = v_bank, stock_value = v_stock, updated_by = auth.uid(), updated_at = now()
    where organization_id = p_organization_id;

  -- one date for everything that is an opening balance
  if p_as_on <> v.as_on then
    update journal_entries set entry_date = p_as_on where organization_id = p_organization_id and reference_type = 'opening_balance';
    update sales_invoices set created_at = (p_as_on::timestamp + interval '12 hours') at time zone v_tz
      where organization_id = p_organization_id and type = 'opening';
    update purchase_invoices set created_at = (p_as_on::timestamp + interval '12 hours') at time zone v_tz
      where organization_id = p_organization_id and is_opening;
  end if;
end;
$function$;

create or replace function public.add_opening_due(p_organization_id uuid, p_kind text, p_party_id uuid, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v opening_balances%rowtype; v_id uuid; v_amount numeric := round(coalesce(p_amount, 0), 2); v_name text; v_no text; v_at timestamptz;
begin
  v := public._opening_row(p_organization_id);
  if v_amount <= 0 or v_amount > 1000000000 then raise exception 'invalid_amount: enter an amount above zero'; end if;
  v_at := (v.as_on::timestamp + interval '12 hours') at time zone public._org_tz(p_organization_id);

  if p_kind = 'customer' then
    select name into v_name from customers where id = p_party_id and organization_id = p_organization_id;
    if v_name is null then raise exception 'not_found: customer not found'; end if;
    if exists (select 1 from sales_invoices where organization_id = p_organization_id and customer_id = p_party_id and type = 'opening') then
      raise exception 'opening_exists: this customer already has an opening balance';
    end if;
    v_no := public.next_document_number(p_organization_id, 'opening_due', 'OB');
    insert into sales_invoices (organization_id, invoice_number, customer_id, type, subtotal, discount, tax, total, taxable_value,
      amount_paid, amount_due, created_by, created_at, notes)
    values (p_organization_id, v_no, p_party_id, 'opening', v_amount, 0, 0, v_amount, 0, 0, v_amount, auth.uid(), v_at, 'Opening balance')
    returning id into v_id;
    update customers set pending_amount = coalesce(pending_amount, 0) + v_amount where id = p_party_id;
    perform public._post_opening(p_organization_id, '1100', v_amount, 'Opening balance: ' || v_name || ' owes us', v_id, 'openingdue:' || v_id::text, v.as_on);
  elsif p_kind = 'supplier' then
    select name into v_name from suppliers where id = p_party_id and organization_id = p_organization_id;
    if v_name is null then raise exception 'not_found: supplier not found'; end if;
    if exists (select 1 from purchase_invoices where organization_id = p_organization_id and supplier_id = p_party_id and is_opening) then
      raise exception 'opening_exists: this supplier already has an opening balance';
    end if;
    v_no := public.next_document_number(p_organization_id, 'opening_due', 'OB');
    insert into purchase_invoices (organization_id, invoice_number, supplier_id, is_opening, subtotal, discount, tax, total,
      amount_paid, amount_due, created_by, created_at, notes)
    values (p_organization_id, v_no, p_party_id, true, v_amount, 0, 0, v_amount, 0, v_amount, auth.uid(), v_at, 'Opening balance')
    returning id into v_id;
    update suppliers set outstanding_amount = coalesce(outstanding_amount, 0) + v_amount where id = p_party_id;
    perform public._post_opening(p_organization_id, '2000', -v_amount, 'Opening balance: we owe ' || v_name, v_id, 'openingdue:' || v_id::text, v.as_on);
  else
    raise exception 'invalid_request: choose customer or supplier';
  end if;
  return v_id;
end;
$function$;

create or replace function public.remove_opening_due(p_organization_id uuid, p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v opening_balances%rowtype; v_party uuid; v_total numeric; v_paid numeric; v_due numeric; v_no text;
begin
  v := public._opening_row(p_organization_id);
  if p_kind = 'customer' then
    select customer_id, total, amount_paid, amount_due, invoice_number into v_party, v_total, v_paid, v_due, v_no from sales_invoices
    where id = p_id and organization_id = p_organization_id and type = 'opening' for update;
  elsif p_kind = 'supplier' then
    select supplier_id, total, amount_paid, amount_due, invoice_number into v_party, v_total, v_paid, v_due, v_no from purchase_invoices
    where id = p_id and organization_id = p_organization_id and is_opening for update;
  end if;
  if v_party is null then raise exception 'not_found: opening balance not found'; end if;
  if v_paid <> 0 or v_due <> v_total then
    raise exception 'opening_paid: a payment is already recorded on this opening balance';
  end if;
  if p_kind = 'customer' then
    delete from sales_invoices where id = p_id;
    update customers set pending_amount = greatest(coalesce(pending_amount, 0) - v_total, 0) where id = v_party;
    perform public._post_opening(p_organization_id, '1100', -v_total, 'Opening balance removed: ' || v_no, p_id, 'openingdueremoved:' || p_id::text, v.as_on);
  else
    delete from purchase_invoices where id = p_id;
    update suppliers set outstanding_amount = greatest(coalesce(outstanding_amount, 0) - v_total, 0) where id = v_party;
    perform public._post_opening(p_organization_id, '2000', v_total, 'Opening balance removed: ' || v_no, p_id, 'openingdueremoved:' || p_id::text, v.as_on);
  end if;
end;
$function$;

-- what the screen shows, with a suggested stock value: stock in hand at cost,
-- less what the books already have (so sales and purchases made since are allowed for)
create or replace function public.get_opening_balances(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare v opening_balances%rowtype; v_stock numeric; v_books numeric; v_nocost int; v_day date;
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'not_authorized: only the owner or an admin can see opening balances';
  end if;
  select * into v from opening_balances where organization_id = p_organization_id;
  select (coalesce(created_at, now()) at time zone public._org_tz(id))::date into v_day from organizations where id = p_organization_id;
  select coalesce(sum(stock * purchase_price), 0), count(*) filter (where stock > 0 and coalesce(purchase_price, 0) = 0)
    into v_stock, v_nocost from products where organization_id = p_organization_id and stock > 0;
  select coalesce(sum(l.debit - l.credit), 0) into v_books
    from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
    where a.organization_id = p_organization_id and a.code = '1200';
  return jsonb_build_object(
    'saved', v.updated_by is not null,
    'as_on', coalesce(v.as_on, v_day), 'cash', coalesce(v.cash, 0), 'bank', coalesce(v.bank, 0), 'stock_value', coalesce(v.stock_value, 0),
    'suggested_stock', greatest(round(v_stock - (v_books - coalesce(v.stock_value, 0))), 0),
    'products_without_cost', v_nocost,
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'number', s.invoice_number, 'name', c.name, 'total', s.total, 'paid', s.amount_paid, 'due', s.amount_due) order by c.name)
       from sales_invoices s join customers c on c.id = s.customer_id where s.organization_id = p_organization_id and s.type = 'opening'), '[]'::jsonb),
    'suppliers', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.invoice_number, 'name', u.name, 'total', p.total, 'paid', p.amount_paid, 'due', p.amount_due) order by u.name)
       from purchase_invoices p join suppliers u on u.id = p.supplier_id where p.organization_id = p_organization_id and p.is_opening), '[]'::jsonb));
end;
$function$;

revoke execute on function public.save_opening_balances(uuid, date, numeric, numeric, numeric), public.add_opening_due(uuid, text, uuid, numeric),
  public.remove_opening_due(uuid, text, uuid), public.get_opening_balances(uuid) from public, anon;
grant execute on function public.save_opening_balances(uuid, date, numeric, numeric, numeric), public.add_opening_due(uuid, text, uuid, numeric),
  public.remove_opening_due(uuid, text, uuid), public.get_opening_balances(uuid) to authenticated;

-- writing off an old due would reduce Sales and GST that never came from this app: not allowed
create or replace function public._opening_writeoff_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  raise exception 'opening_writeoff: an opening balance cannot be written off as a discount';
end;
$function$;
revoke execute on function public._opening_writeoff_guard() from public, anon, authenticated;
drop trigger if exists opening_writeoff_guard on public.sales_invoices;
create trigger opening_writeoff_guard before update of written_off on public.sales_invoices
  for each row when (new.type = 'opening' and new.written_off is distinct from old.written_off)
  execute function public._opening_writeoff_guard();

-- GST report and Tally export: same as before, but supplier opening balances are not purchases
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
           c.name as customer, nullif(trim(c.gst), '') as gstin
    from sales_invoices s left join customers c on c.id = s.customer_id
    where s.organization_id = p_organization_id and s.type = 'invoice'
      and (s.created_at at time zone v_tz)::date between p_from and p_to
  ), cn as (
    select c.id, c.credit_note_number as number, (c.created_at at time zone v_tz)::date as date,
           s.invoice_number as invoice_number, coalesce(s.is_inter_state, false) as inter,
           c.total - coalesce(c.tax_amount, 0) as taxable, coalesce(c.tax_amount, 0) as tax, c.total,
           cu.name as customer, nullif(trim(cu.gst), '') as gstin
    from credit_notes c
    join sales_invoices s on s.id = c.sales_invoice_id
    left join customers cu on cu.id = c.customer_id
    where c.organization_id = p_organization_id
      and (c.created_at at time zone v_tz)::date between p_from and p_to
  ), pur as (
    select p.id, p.invoice_number as number,
           coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) as date,
           coalesce(p.is_inter_state, false) as inter, p.subtotal - coalesce(p.discount, 0) as taxable,
           coalesce(p.tax, 0) as tax, su.name as supplier, nullif(trim(su.gst), '') as gstin
    from purchase_invoices p left join suppliers su on su.id = p.supplier_id
    where not p.is_opening and p.organization_id = p_organization_id
      and coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) between p_from and p_to
  ), dn as (
    select d.id, d.debit_note_number as number, (d.created_at at time zone v_tz)::date as date,
           p.invoice_number as purchase_number, nullif(trim(p.supplier_invoice_number), '') as supplier_bill,
           coalesce(p.is_inter_state, false) as inter,
           d.total - coalesce(d.tax_amount, 0) as taxable, coalesce(d.tax_amount, 0) as tax, d.total,
           su.name as supplier, nullif(trim(su.gst), '') as gstin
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
        select coalesce(nullif(trim(p.hsn), ''), 'N/A') as hsn, sum(i.quantity) as qty,
               sum(coalesce(i.taxable_amount, i.total)) as taxable
        from sales_invoice_items i
        join sales_invoices s on s.id = i.invoice_id
        left join products p on p.id = i.product_id
        where s.organization_id = p_organization_id and s.type = 'invoice'
          and (s.created_at at time zone v_tz)::date between p_from and p_to
        group by coalesce(nullif(trim(p.hsn), ''), 'N/A')) h), '[]'::jsonb),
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

CREATE OR REPLACE FUNCTION public.get_tally_export(p_organization_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tz text; v_org jsonb;
  v_sales jsonb; v_returns jsonb; v_receipts jsonb; v_writeoffs jsonb;
  v_purchases jsonb; v_payments jsonb; v_expenses jsonb; v_parties jsonb; v_debitnotes jsonb;
  v_used uuid[];
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can export to Tally';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'invalid_request: choose a start and an end date';
  end if;
  if p_to - p_from > 400 then
    raise exception 'invalid_request: choose a period of at most one year';
  end if;

  v_tz := public._org_tz(p_organization_id);
  select jsonb_build_object('name', name, 'state', state, 'gstin', gst_number) into v_org
  from organizations where id = p_organization_id;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_sales from (
    select s.id, s.invoice_number as number, (s.created_at at time zone v_tz)::date as date,
      s.customer_id as party_id, coalesce(s.is_inter_state, false) as inter_state,
      s.total, coalesce(s.round_off, 0) as round_off,
      greatest(least(s.amount_paid - coalesce((select sum(pp.amount) from sales_payments pp where pp.invoice_id = s.id), 0), s.total), 0) as paid,
      s.payment_method as method,
      coalesce((select jsonb_agg(jsonb_build_object('rate', b.rate, 'taxable', b.taxable, 'tax', b.tax) order by b.rate) from (
        select coalesce(i.tax_rate, 0) as rate,
               sum(coalesce(i.taxable_amount,
                   case when i.price_mode = 'inclusive'
                        -- price already includes GST: take the GST out
                        then i.total - coalesce(i.discount_amount, 0) - coalesce(i.tax_amount, 0)
                        -- older bills, GST added on top: the line amount is before GST (less its share of the bill discount)
                        else i.total * case when s.subtotal > 0 then (s.subtotal - coalesce(s.discount, 0)) / s.subtotal else 1 end
                   end)) as taxable,
               sum(coalesce(i.tax_amount, 0)) as tax
        from sales_invoice_items i where i.invoice_id = s.id group by coalesce(i.tax_rate, 0)) b), '[]'::jsonb) as lines
    from sales_invoices s
    where s.organization_id = p_organization_id and s.type = 'invoice'
      and (s.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_returns from (
    select c.id, c.credit_note_number as number, (c.created_at at time zone v_tz)::date as date,
      c.customer_id as party_id, s.invoice_number as invoice_number,
      coalesce(s.is_inter_state, false) as inter_state,
      c.total, coalesce(c.tax_amount, 0) as tax, coalesce(c.cash_refunded, 0) as cash
    from credit_notes c join sales_invoices s on s.id = c.sales_invoice_id
    where c.organization_id = p_organization_id
      and (c.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_receipts from (
    select p.id, (p.created_at at time zone v_tz)::date as date, s.customer_id as party_id,
      s.invoice_number, p.amount, p.payment_method as method
    from sales_payments p join sales_invoices s on s.id = p.invoice_id
    where p.organization_id = p_organization_id
      and (p.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_writeoffs from (
    select e.id, (e.created_at at time zone v_tz)::date as date, s.customer_id as party_id,
      s.invoice_number, coalesce(s.is_inter_state, false) as inter_state,
      coalesce((select sum(l.credit) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
                where l.journal_entry_id = e.id and a.code = '1100'), 0) as amount,
      coalesce((select sum(l.debit) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
                where l.journal_entry_id = e.id and a.code = '2100'), 0) as gst
    from journal_entries e join sales_invoices s on s.id = e.reference_id
    where e.organization_id = p_organization_id and e.reference_type = 'sales_invoice_writeoff'
      and (e.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_purchases from (
    select p.id, p.invoice_number as number,
      coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) as date,
      nullif(trim(p.supplier_invoice_number), '') as reference, p.supplier_id as party_id,
      coalesce(p.is_inter_state, false) as inter_state, p.total, coalesce(p.round_off, 0) as round_off,
      greatest(least(p.amount_paid - coalesce((select sum(pp.amount) from purchase_payments pp where pp.invoice_id = p.id), 0), p.total), 0) as paid,
      p.payment_method as method,
      coalesce((select jsonb_agg(jsonb_build_object('rate', b.rate, 'taxable', b.taxable, 'tax', b.tax) order by b.rate) from (
        select coalesce(i.tax_rate, 0) as rate,
               case when p.subtotal > 0 then round(sum(i.total) * (p.subtotal - coalesce(p.discount, 0)) / p.subtotal, 2) else 0 end as taxable,
               sum(coalesce(i.tax_amount, 0)) as tax
        from purchase_invoice_items i where i.purchase_invoice_id = p.id group by coalesce(i.tax_rate, 0)) b), '[]'::jsonb) as lines
    from purchase_invoices p
    where not p.is_opening and p.organization_id = p_organization_id
      and coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_debitnotes from (
    select d.id, d.debit_note_number as number, (d.created_at at time zone v_tz)::date as date,
      d.supplier_id as party_id, p.invoice_number as purchase_number,
      coalesce(p.is_inter_state, false) as inter_state,
      d.total, coalesce(d.tax_amount, 0) as tax, coalesce(d.cash_refund, 0) as cash
    from debit_notes d join purchase_invoices p on p.id = d.purchase_invoice_id
    where d.organization_id = p_organization_id
      and (d.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_payments from (
    select p.id, (p.created_at at time zone v_tz)::date as date, pi.supplier_id as party_id,
      pi.invoice_number, p.amount, p.payment_method as method
    from purchase_payments p join purchase_invoices pi on pi.id = p.invoice_id
    where p.organization_id = p_organization_id
      and (p.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.id), '[]'::jsonb) into v_expenses from (
    select e.id, e.expense_date::date as date, coalesce(ec.name, 'Uncategorized') as category, e.amount
    from expenses e left join expense_categories ec on ec.id = e.category_id
    where e.organization_id = p_organization_id and e.expense_date::date between p_from and p_to
  ) x;

  select coalesce(array_agg(distinct u.pid), '{}'::uuid[]) into v_used from (
    select (e->>'party_id')::uuid as pid
    from jsonb_array_elements(v_sales || v_returns || v_receipts || v_writeoffs || v_purchases || v_payments || v_debitnotes) e
    where e->>'party_id' is not null) u;

  -- rank keeps ledger names stable between exports when two parties share a name
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'name', r.name, 'state', r.state, 'gstin', r.gstin, 'rank', r.rank)
                            order by r.kind, r.name, r.id), '[]'::jsonb) into v_parties
  from (
    select a.*, row_number() over (partition by lower(btrim(a.name)) order by (a.kind = 'supplier'), a.id) as rank
    from (
      select id, 'customer'::text as kind, name, state, nullif(trim(gst), '') as gstin
      from customers where organization_id = p_organization_id
      union all
      select id, 'supplier'::text, name, state, nullif(trim(gst), '')
      from suppliers where organization_id = p_organization_id
    ) a
  ) r
  where r.id = any (v_used);

  return jsonb_build_object(
    'org', v_org, 'from', p_from, 'to', p_to,
    'sales', v_sales, 'returns', v_returns, 'receipts', v_receipts, 'writeoffs', v_writeoffs,
    'purchases', v_purchases, 'payments', v_payments, 'debitnotes', v_debitnotes, 'expenses', v_expenses, 'parties', v_parties
  );
end;
$function$;
grant execute on function public.get_gst_report(uuid, date, date) to authenticated;
grant execute on function public.get_tally_export(uuid, date, date) to authenticated;

commit;

-- Check: functions_ready = 4
select count(*) as functions_ready from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('save_opening_balances', 'add_opening_due', 'remove_opening_due', 'get_opening_balances');
