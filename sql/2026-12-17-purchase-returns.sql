-- =====================================================================
-- CycleFlow: return goods to a supplier (debit notes)
-- (rebuilt 21 Dec 2026 from the live database definitions)
--
-- A return is always made against one purchase bill:
--  * stock goes down
--  * the money comes off what the shop still owes that supplier; if the bill
--    was already paid, the rest is recorded as cash the supplier gives back
--  * the books: Payable / Cash  ->  Inventory + GST Input Credit
--  * the GST report shows the input credit given back
--  * the Tally export writes a "Debit Note" voucher
--
-- Run AFTER 2026-12-09-hardening.sql and 2026-12-17-cost-of-goods.sql.
-- Safe to run more than once. If hardening is ever run again, run this again afterwards.
-- =====================================================================

begin;

-- 1. Tables --------------------------------------------------------------
create table if not exists public.debit_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_invoice_id uuid not null references public.purchase_invoices(id),
  supplier_id uuid references public.suppliers(id),
  debit_note_number text not null,
  reason text,
  total numeric not null default 0,
  tax_amount numeric not null default 0,
  applied_to_due numeric not null default 0,
  cash_refund numeric not null default 0,
  idempotency_key text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (organization_id, debit_note_number)
);

create unique index if not exists idx_debit_notes_idempotency
  on public.debit_notes (organization_id, idempotency_key) where idempotency_key is not null;
create index if not exists idx_debit_notes_bill on public.debit_notes (purchase_invoice_id);

create table if not exists public.debit_note_items (
  id uuid primary key default gen_random_uuid(),
  debit_note_id uuid not null references public.debit_notes(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity integer not null check (quantity > 0),
  tax_rate numeric,
  taxable numeric not null default 0,
  tax_amount numeric not null default 0,
  total numeric not null default 0
);

create index if not exists idx_debit_note_items_note on public.debit_note_items (debit_note_id);

-- Members of the shop can read returns. Nobody writes to these tables directly:
-- only create_debit_note() below can, so stock, dues and the books always agree.
alter table public.debit_notes enable row level security;
alter table public.debit_note_items enable row level security;

drop policy if exists "members can view debit notes" on public.debit_notes;
create policy "members can view debit notes" on public.debit_notes
  for select using (organization_id in (select public.user_org_ids()));

drop policy if exists "members can view debit note items" on public.debit_note_items;
create policy "members can view debit note items" on public.debit_note_items
  for select using (debit_note_id in (select id from public.debit_notes
                                       where organization_id in (select public.user_org_ids())));

revoke insert, update, delete on public.debit_notes, public.debit_note_items from anon, authenticated;
grant select on public.debit_notes, public.debit_note_items to authenticated;

-- 2. Record a return -------------------------------------------------------
-- p_items: [{ "product_id": "...", "quantity": 2 }, ...]
create or replace function public.create_debit_note(
  p_organization_id uuid,
  p_purchase_invoice_id uuid,
  p_items jsonb,
  p_reason text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_inv purchase_invoices%rowtype;
  v_line record;
  v_existing uuid; v_dn_id uuid; v_warehouse_id uuid; v_supplier_due numeric;
  v_bought int; v_returned int; v_net_all numeric; v_tax_all numeric; v_rate numeric;
  v_factor numeric; v_gross_all numeric; v_refund numeric; v_tax_part numeric;
  v_total numeric := 0; v_total_tax numeric := 0; v_applied numeric; v_cash numeric;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot return goods';
  end if;

  select * into v_inv from purchase_invoices
  where id = p_purchase_invoice_id and organization_id = p_organization_id
  for update;
  if not found then raise exception 'not_found: purchase bill not found'; end if;

  if p_idempotency_key is not null then
    select id into v_existing from debit_notes
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invalid_request: choose at least one item to return';
  end if;

  -- spreads the bill's round-off over the lines, so returning everything gives back exactly the bill total
  v_factor := case when (v_inv.subtotal - v_inv.discount + v_inv.tax) > 0
                   then v_inv.total / (v_inv.subtotal - v_inv.discount + v_inv.tax) else 1 end;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  insert into debit_notes (organization_id, purchase_invoice_id, supplier_id, debit_note_number, reason, idempotency_key, created_by)
  values (p_organization_id, p_purchase_invoice_id, v_inv.supplier_id,
          public.next_document_number(p_organization_id, 'debit_note', 'DN'),
          nullif(btrim(coalesce(p_reason, '')), ''), p_idempotency_key, auth.uid())
  returning id into v_dn_id;

  for v_line in
    select x.product_id::uuid as product_id, sum(x.quantity)::int as quantity
    from jsonb_to_recordset(p_items) as x(product_id text, quantity numeric)
    group by x.product_id
  loop
    if v_line.quantity is null or v_line.quantity <= 0 then
      raise exception 'invalid_quantity: quantity must be positive';
    end if;

    select coalesce(sum(i.quantity), 0)::int,
           coalesce(sum(i.total), 0) * case when v_inv.subtotal > 0 then (v_inv.subtotal - v_inv.discount) / v_inv.subtotal else 1 end,
           coalesce(sum(coalesce(i.tax_amount, 0)), 0),
           max(i.tax_rate)
    into v_bought, v_net_all, v_tax_all, v_rate
    from purchase_invoice_items i
    where i.purchase_invoice_id = p_purchase_invoice_id and i.product_id = v_line.product_id;

    if v_bought = 0 then raise exception 'not_found: that product is not on this bill'; end if;

    select coalesce(sum(di.quantity), 0)::int into v_returned
    from debit_note_items di join debit_notes d on d.id = di.debit_note_id
    where d.purchase_invoice_id = p_purchase_invoice_id and di.product_id = v_line.product_id and d.id <> v_dn_id;

    if v_returned + v_line.quantity > v_bought then
      raise exception 'over_return: cannot return more than was bought on this bill';
    end if;

    v_gross_all := (v_net_all + v_tax_all) * v_factor;
    v_refund := round(v_gross_all * (v_returned + v_line.quantity) / v_bought) - round(v_gross_all * v_returned / v_bought);
    v_tax_part := round(v_tax_all * (v_returned + v_line.quantity) / v_bought) - round(v_tax_all * v_returned / v_bought);
    v_tax_part := least(greatest(v_tax_part, 0), greatest(v_refund, 0));

    insert into debit_note_items (debit_note_id, product_id, quantity, tax_rate, taxable, tax_amount, total)
    values (v_dn_id, v_line.product_id, v_line.quantity, v_rate, v_refund - v_tax_part, v_tax_part, v_refund);

    -- fails with "insufficient_stock" if the goods are no longer in the main warehouse
    perform public.adjust_stock(p_organization_id, v_line.product_id, v_warehouse_id,
      -v_line.quantity, 'purchase_return', 'debit_note', v_dn_id, null);

    v_total := v_total + v_refund;
    v_total_tax := v_total_tax + v_tax_part;
  end loop;

  if v_total <= 0 then raise exception 'invalid_amount: nothing to return'; end if;

  v_applied := least(v_total, greatest(v_inv.amount_due, 0));
  v_cash := v_total - v_applied;

  if v_applied > 0 then
    update purchase_invoices set amount_due = amount_due - v_applied where id = p_purchase_invoice_id;
    if v_inv.supplier_id is not null then
      select outstanding_amount into v_supplier_due from suppliers where id = v_inv.supplier_id;
      update suppliers set outstanding_amount = greatest(coalesce(v_supplier_due, 0) - v_applied, 0)
      where id = v_inv.supplier_id;
    end if;
  end if;

  update debit_notes
  set total = v_total, tax_amount = v_total_tax, applied_to_due = v_applied, cash_refund = v_cash
  where id = v_dn_id;

  perform public._post_journal(
    p_organization_id, 'Purchase return (debit note)', 'debit_note', v_dn_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '2000', 'debit', v_applied),
      jsonb_build_object('account_code', '1000', 'debit', v_cash),
      jsonb_build_object('account_code', '1200', 'credit', v_total - v_total_tax),
      jsonb_build_object('account_code', '1300', 'credit', v_total_tax)
    ),
    'debitnote:' || v_dn_id::text
  );

  return v_dn_id;
end;
$function$;

revoke execute on function public.create_debit_note(uuid, uuid, jsonb, text, text) from public, anon;
grant execute on function public.create_debit_note(uuid, uuid, jsonb, text, text) to authenticated;

-- 3. GST report: purchase returns give back input credit ---------------------
-- SECURITY DEFINER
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
    where p.organization_id = p_organization_id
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

-- 4. Tally export: debit notes ------------------------------------------------
-- SECURITY DEFINER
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
               sum(coalesce(i.taxable_amount, i.total - coalesce(i.discount_amount, 0) - coalesce(i.tax_amount, 0))) as taxable,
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
    where p.organization_id = p_organization_id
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

-- Check: shows the two new tables (no rows inside yet is normal)
select 'debit_notes' as new_table, count(*) as rows from public.debit_notes
union all select 'debit_note_items', count(*) from public.debit_note_items;
