-- =====================================================================
-- CycleFlow: remember the cost of every item at the moment it is sold
-- (rebuilt 21 Dec 2026 from the live database definitions)
--
-- Before: profit used each product's CURRENT purchase price, so changing a
-- purchase price later changed the profit of sales that were already made.
-- After:  every sale line saves its cost when the bill is made. Profit & Loss,
--         the sale's accounting entry and sales returns all use that saved cost.
--
-- Old sale lines get today's purchase price once (the best figure available).
-- Run AFTER 2026-12-09-hardening.sql. Safe to run more than once.
-- If hardening is ever run again, run this file again afterwards.
-- =====================================================================

begin;

-- 1. New columns -------------------------------------------------------
alter table public.sales_invoice_items add column if not exists unit_cost numeric;
alter table public.credit_note_items  add column if not exists unit_cost numeric;

-- 2. Fill old rows once ------------------------------------------------
update public.sales_invoice_items i
set unit_cost = coalesce(p.purchase_price, 0)
from public.products p
where i.unit_cost is null and p.id = i.product_id;

update public.sales_invoice_items set unit_cost = 0 where unit_cost is null;

-- a returned item takes back the cost saved on its sale line
update public.credit_note_items ci
set unit_cost = coalesce((
      select sum(si.quantity * si.unit_cost) / nullif(sum(si.quantity), 0)
      from public.sales_invoice_items si
      join public.credit_notes c on c.sales_invoice_id = si.invoice_id
      where c.id = ci.credit_note_id and si.product_id = ci.product_id
    ), (select purchase_price from public.products p where p.id = ci.product_id), 0)
where ci.unit_cost is null;

-- 3. Every new sale line saves the cost itself ---------------------------
-- The cost always comes from the product, never from what the browser sends.
create or replace function public._sale_item_cost_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    select coalesce(purchase_price, 0) into new.unit_cost from products where id = new.product_id;
    new.unit_cost := coalesce(new.unit_cost, 0);
  else
    new.unit_cost := coalesce(old.unit_cost, new.unit_cost); -- a saved cost never changes; a missing one can be filled
  end if;
  return new;
end;
$function$;

revoke execute on function public._sale_item_cost_guard() from public, anon, authenticated;

drop trigger if exists sales_invoice_items_cost_guard on public.sales_invoice_items;
create trigger sales_invoice_items_cost_guard
  before insert or update of unit_cost on public.sales_invoice_items
  for each row execute function public._sale_item_cost_guard();

-- 4. The sale's accounting entry uses the saved cost ----------------------
create or replace function public._post_sale_journal(p_invoice_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare inv sales_invoices%rowtype; v_tax numeric; v_cost numeric; v_paid numeric;
begin
  select * into inv from sales_invoices where id = p_invoice_id;
  if not found then raise exception 'not_found: invoice not found'; end if;

  v_tax := least(greatest(coalesce(inv.tax, 0), 0), inv.total);
  -- only what was paid when the bill was made; later payments post their own entries
  v_paid := least(greatest(inv.amount_paid - coalesce((select sum(amount) from sales_payments where invoice_id = inv.id), 0), 0), inv.total);
  select coalesce(sum(i.quantity * coalesce(i.unit_cost, p.purchase_price, 0)), 0) into v_cost
  from sales_invoice_items i left join products p on p.id = i.product_id
  where i.invoice_id = p_invoice_id;

  return public._post_journal(
    inv.organization_id, 'Sale invoice', 'sales_invoice', inv.id,
    jsonb_build_array(
      jsonb_build_object('account_code', '1000', 'debit', v_paid),
      jsonb_build_object('account_code', '1100', 'debit', inv.total - v_paid),
      jsonb_build_object('account_code', '4000', 'credit', inv.total - v_tax),
      jsonb_build_object('account_code', '2100', 'credit', v_tax),
      jsonb_build_object('account_code', '5000', 'debit', v_cost),
      jsonb_build_object('account_code', '1200', 'credit', v_cost)
    ),
    'sale:' || inv.id::text
  );
end;
$function$;

revoke execute on function public._post_sale_journal(uuid) from public, anon, authenticated;

-- 5. Sales returns take back the cost saved on the sale ---------------------
-- Same as the live version, except the cost of returned goods and the new unit_cost column.
create or replace function public.create_credit_note(p_organization_id uuid, p_sales_invoice_id uuid, p_items jsonb, p_reason text default null::text, p_idempotency_key text default null::text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_inv sales_invoices%rowtype;
  v_line record;
  v_existing uuid; v_cn_id uuid; v_warehouse_id uuid;
  v_sold int; v_returned int; v_paid numeric; v_tax_all numeric; v_factor numeric;
  v_refund numeric; v_tax_part numeric; v_cost_price numeric;
  v_total_refund numeric := 0; v_total_tax numeric := 0; v_cost numeric := 0;
  v_applied numeric; v_cash numeric; v_pending numeric;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot create returns';
  end if;

  select * into v_inv from sales_invoices
  where id = p_sales_invoice_id and organization_id = p_organization_id and type = 'invoice'
  for update;
  if not found then raise exception 'not_found: invoice not found'; end if;

  if p_idempotency_key is not null then
    select id into v_existing from credit_notes
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invalid_request: choose at least one item to return';
  end if;

  v_factor := case when (v_inv.subtotal + v_inv.tax) > 0 then v_inv.total / (v_inv.subtotal + v_inv.tax) else 1 end;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  insert into credit_notes (
    organization_id, sales_invoice_id, customer_id, credit_note_number, reason, total, idempotency_key
  ) values (
    p_organization_id, p_sales_invoice_id, v_inv.customer_id,
    public.next_document_number(p_organization_id, 'credit_note', 'CN'),
    p_reason, 0, p_idempotency_key
  )
  returning id into v_cn_id;

  for v_line in
    select x.product_id::uuid as product_id, sum(x.quantity)::int as quantity
    from jsonb_to_recordset(p_items) as x(product_id text, quantity numeric)
    group by x.product_id
  loop
    if v_line.quantity <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;

    select coalesce(sum(i.quantity), 0)::int,
           coalesce(sum(case when i.price_mode = 'inclusive'
                             then i.total - coalesce(i.discount_amount, 0)
                             else (i.total + coalesce(i.tax_amount, 0)) * v_factor end), 0),
           coalesce(sum(case when i.price_mode = 'inclusive'
                             then coalesce(i.tax_amount, 0)
                             else coalesce(i.tax_amount, 0) * v_factor end), 0)
    into v_sold, v_paid, v_tax_all
    from sales_invoice_items i
    where i.invoice_id = p_sales_invoice_id and i.product_id = v_line.product_id;

    if v_sold = 0 then raise exception 'not_found: that product is not on this invoice'; end if;

    select coalesce(sum(ci.quantity), 0)::int into v_returned
    from credit_note_items ci
    join credit_notes c on c.id = ci.credit_note_id
    where c.sales_invoice_id = p_sales_invoice_id and ci.product_id = v_line.product_id and c.id <> v_cn_id;

    if v_returned + v_line.quantity > v_sold then
      raise exception 'over_return: cannot return more than was sold on this invoice';
    end if;

    v_refund := round(v_paid * (v_returned + v_line.quantity) / v_sold) - round(v_paid * v_returned / v_sold);
    v_tax_part := round(v_tax_all * (v_returned + v_line.quantity) / v_sold) - round(v_tax_all * v_returned / v_sold);

    -- cost saved on the sale line (average if the product is on the bill more than once)
    select sum(i.quantity * coalesce(i.unit_cost, p.purchase_price, 0)) / nullif(sum(i.quantity), 0)
    into v_cost_price
    from sales_invoice_items i left join products p on p.id = i.product_id
    where i.invoice_id = p_sales_invoice_id and i.product_id = v_line.product_id;
    v_cost_price := coalesce(v_cost_price, 0);

    insert into credit_note_items (credit_note_id, product_id, quantity, unit_price, total, unit_cost)
    values (v_cn_id, v_line.product_id, v_line.quantity, v_refund / v_line.quantity, v_refund, v_cost_price);

    v_cost := v_cost + round(v_line.quantity * v_cost_price, 2);

    perform public.adjust_stock(p_organization_id, v_line.product_id, v_warehouse_id,
      v_line.quantity, 'return', 'credit_note', v_cn_id, null);

    v_total_refund := v_total_refund + v_refund;
    v_total_tax := v_total_tax + v_tax_part;
  end loop;

  if v_total_refund <= 0 then raise exception 'invalid_amount: nothing to refund'; end if;

  v_applied := least(v_total_refund, greatest(v_inv.amount_due, 0));
  v_cash := v_total_refund - v_applied;

  if v_applied > 0 then
    update sales_invoices set amount_due = amount_due - v_applied where id = p_sales_invoice_id;
    if v_inv.customer_id is not null then
      select pending_amount into v_pending from customers where id = v_inv.customer_id;
      update customers set pending_amount = greatest(coalesce(v_pending, 0) - v_applied, 0)
      where id = v_inv.customer_id;
    end if;
  end if;

  update credit_notes
  set total = v_total_refund, tax_amount = v_total_tax, cash_refunded = v_cash
  where id = v_cn_id;

  perform public._post_journal(
    p_organization_id, 'Credit note / return', 'credit_note', v_cn_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '4000', 'debit', v_total_refund - v_total_tax),
      jsonb_build_object('account_code', '2100', 'debit', v_total_tax),
      jsonb_build_object('account_code', '1100', 'credit', v_applied),
      jsonb_build_object('account_code', '1000', 'credit', v_cash),
      jsonb_build_object('account_code', '1200', 'debit', v_cost),
      jsonb_build_object('account_code', '5000', 'credit', v_cost)
    ),
    'creditnote:' || v_cn_id::text
  );

  return v_cn_id;
end;
$function$;

-- 6. Profit & Loss uses the saved costs -------------------------------------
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
grant execute on function public.create_credit_note(uuid, uuid, jsonb, text, text) to authenticated;

commit;

-- Check: should show 0 (every sale line has a saved cost)
select count(*) as sale_lines_without_cost from public.sales_invoice_items where unit_cost is null;
