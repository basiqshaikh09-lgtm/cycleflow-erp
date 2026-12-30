-- =====================================================================
-- CycleFlow: correct a finished bill (31 Dec 2026). Run after 2026-12-30-offline-bills.sql. Safe to run again.
--
-- The owner, an admin or a manager can correct a bill. The bill number and date stay the same.
-- Everything that hangs on the bill is corrected in the same step, or nothing is:
--   stock (only the difference), customer dues, the accounting entry, and with them GST, P&L and Tally.
--   * The bill as it was is kept in bill_versions, with who, when and why. Nobody can change or delete that.
--   * GST is worked out exactly as in complete_sale. An item that was already on the bill keeps the GST rate
--     and the cost it was sold with; a new item gets today's.
--   * If the customer had paid more than the new total, the money given back is recorded today.
--   * Not possible: locked months, bills with a return, bills with a written-off balance, and old bills
--     with GST added on top.
-- =====================================================================
begin;

create table if not exists public.bill_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.sales_invoices(id) on delete cascade,
  version int not null,                    -- 1 = the bill as it was first made
  saved jsonb not null,                    -- the whole bill before this correction
  reason text not null,
  money_back numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid,
  created_name text,
  unique (invoice_id, version)
);
create index if not exists bill_versions_org on public.bill_versions (organization_id, created_at desc);
alter table public.bill_versions enable row level security;
revoke all on public.bill_versions from public, anon, authenticated;
grant select on public.bill_versions to authenticated;
drop policy if exists "office can view earlier bills" on public.bill_versions;
create policy "office can view earlier bills" on public.bill_versions for select to authenticated using (organization_id in (select public._office_org_ids()));

-- the bill discount over the lines in whole rupees, largest remainder first (the same steps as in complete_sale)
create or replace function public._share_discount(p_amounts numeric[], p_discount numeric)
returns numeric[]
language plpgsql
immutable
as $function$
declare v_n int := coalesce(array_length(p_amounts, 1), 0); v_shares numeric[] := '{}'; v_rems numeric[] := '{}'; v_gross numeric := 0; v_left numeric; v_num numeric; v_pick int; v_best numeric; i int;
begin
  for i in 1..v_n loop v_shares[i] := 0; v_rems[i] := 0; v_gross := v_gross + round(p_amounts[i] * 100); end loop;
  if p_discount <= 0 or v_gross <= 0 then return v_shares; end if;
  v_left := p_discount;
  for i in 1..v_n loop
    v_num := p_discount * round(p_amounts[i] * 100);
    v_shares[i] := div(v_num, v_gross); v_rems[i] := mod(v_num, v_gross); v_left := v_left - v_shares[i];
  end loop;
  while v_left > 0 loop
    v_pick := null; v_best := -1;
    for i in 1..v_n loop if v_rems[i] > v_best and v_shares[i] + 1 <= p_amounts[i] then v_pick := i; v_best := v_rems[i]; end if; end loop;
    if v_pick is null then for i in 1..v_n loop if v_rems[i] > v_best then v_pick := i; v_best := v_rems[i]; end if; end loop; end if;
    if v_pick is null then v_pick := 1; end if;
    v_shares[v_pick] := v_shares[v_pick] + 1; v_rems[v_pick] := -1; v_left := v_left - 1;
  end loop;
  return v_shares;
end;
$function$;

create or replace function public._bill_picture(p_invoice_id uuid)
returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object(
    'invoice_number', s.invoice_number, 'date', s.created_at, 'customer_id', s.customer_id, 'customer', s.bill_to, 'payment_method', s.payment_method,
    'subtotal', s.subtotal, 'discount', s.discount, 'tax', s.tax, 'taxable_value', s.taxable_value, 'round_off', s.round_off, 'total', s.total,
    'amount_paid', s.amount_paid, 'amount_due', s.amount_due, 'place_of_supply', s.place_of_supply, 'is_inter_state', s.is_inter_state,
    'items', coalesce((select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', i.product_name, 'sku', i.product_sku, 'hsn', i.hsn, 'quantity', i.quantity, 'unit_price', i.unit_price,
        'total', i.total, 'tax_rate', i.tax_rate, 'tax_amount', i.tax_amount, 'discount_amount', i.discount_amount, 'unit_cost', i.unit_cost) order by i.product_name, i.id)
      from sales_invoice_items i where i.invoice_id = s.id), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('at', p.created_at, 'amount', p.amount, 'method', p.payment_method) order by p.created_at, p.id) from sales_payments p where p.invoice_id = s.id), '[]'::jsonb))
  from sales_invoices s where s.id = p_invoice_id;
$function$;

-- p_items: [{item_id?, product_id, quantity, unit_price}]   p_paid: paid when the bill was made (later payments are kept)
-- p_money_back: how the extra money was given back (cash, upi...), needed only if more was paid than the new total
-- p_version: how many corrections the screen knew about (stops two people correcting the same bill)
create or replace function public.edit_sale(p_invoice_id uuid, p_items jsonb, p_customer_id uuid, p_discount numeric, p_payment_method text, p_paid numeric, p_reason text, p_version int, p_money_back text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v sales_invoices%rowtype; v_org uuid; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), ''); v_old jsonb; v_new jsonb; v_versions int; v_lock date; v_tz text; v_day date;
  v_row record; v_n int; v_qty int; v_price numeric; v_gross numeric := 0; v_amounts numeric[] := '{}'; v_shares numeric[]; v_item uuid[] := '{}'; v_rate numeric[] := '{}'; v_used uuid[] := '{}'; v_id uuid; v_r numeric;
  v_net numeric; v_tax numeric; v_total_tax numeric := 0; v_total_taxable numeric := 0; v_total numeric; v_method text; v_paid numeric; v_later numeric; v_back numeric; v_extra numeric; v_due numeric; v_pay uuid;
  v_state text; v_org_state text; v_wh uuid; v_stock jsonb := '{}'::jsonb; v_entry journal_entries%rowtype; v_entries int; v_ticked numeric; v_changes jsonb := '[]'::jsonb;
begin
  select * into v from sales_invoices where id = p_invoice_id and type = 'invoice' for update;
  v_org := v.organization_id;
  if v.id is null or not exists (select 1 from org_members where organization_id = v_org and user_id = auth.uid()) then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org and user_id = auth.uid() and role in ('owner', 'admin', 'manager')) then
    raise exception 'not_authorized: only the owner, an admin or a manager can correct a bill';
  end if;
  if v_reason is null or length(v_reason) < 3 then raise exception 'reason_needed: write why the bill is corrected'; end if;

  v_tz := public._org_tz(v_org); v_day := (v.created_at at time zone v_tz)::date;
  select locked_through into v_lock from period_locks where organization_id = v_org;
  if v_day <= v_lock then raise exception 'month_locked: this period is locked up to %', to_char(v_lock, 'FMDD Mon YYYY'); end if;
  if exists (select 1 from credit_notes where sales_invoice_id = v.id) then raise exception 'bill_has_return: a bill with a return cannot be corrected'; end if;
  if v.written_off <> 0 then raise exception 'bill_written_off: a bill with a written-off balance cannot be corrected'; end if;
  if exists (select 1 from sales_invoice_items where invoice_id = v.id and price_mode is distinct from 'inclusive') then raise exception 'bill_old_style: this old bill has GST added on top'; end if;
  select count(*) into v_versions from bill_versions where invoice_id = v.id;
  if p_version is distinct from v_versions then raise exception 'bill_changed: someone corrected this bill meanwhile'; end if;
  v_old := public._bill_picture(v.id);

  -- ---- the new lines
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'invalid_request: the bill has no items'; end if;
  v_n := jsonb_array_length(p_items);
  if v_n > 500 then raise exception 'invalid_request: too many items'; end if;
  p_discount := round(coalesce(p_discount, 0));
  if p_discount < 0 then raise exception 'invalid_discount: discount cannot be negative'; end if;
  v_method := lower(btrim(coalesce(p_payment_method, '')));
  if v_method !~ '^[a-z_]{2,20}$' then raise exception 'invalid_request: choose how it was paid'; end if;

  for v_row in select value as x, ordinality::int as idx from jsonb_array_elements(p_items) with ordinality loop
    v_qty := (v_row.x->>'quantity')::int; v_price := (v_row.x->>'unit_price')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;
    if v_price is null or v_price < 0 then raise exception 'invalid_price: price cannot be negative'; end if;
    if not exists (select 1 from products where id = (v_row.x->>'product_id')::uuid and organization_id = v_org) then raise exception 'not_found: product not found'; end if;
    -- the same line as before, or another line of the same product: it keeps its GST rate, cost and name
    v_id := null; v_r := null;
    select id, tax_rate into v_id, v_r from sales_invoice_items
    where invoice_id = v.id and product_id = (v_row.x->>'product_id')::uuid and id <> all (v_used)
    order by (id::text = coalesce(v_row.x->>'item_id', '')) desc, id limit 1;
    if v_id is null then
      select tax_rate into v_r from sales_invoice_items where invoice_id = v.id and product_id = (v_row.x->>'product_id')::uuid limit 1;
      if v_r is null then select gst_rate into v_r from products where id = (v_row.x->>'product_id')::uuid; end if;
    else
      v_used := v_used || v_id;
    end if;
    v_item[v_row.idx] := v_id; v_rate[v_row.idx] := coalesce(v_r, 18);
    v_amounts[v_row.idx] := v_qty * v_price; v_gross := v_gross + v_amounts[v_row.idx];
  end loop;
  if p_discount > v_gross then raise exception 'invalid_discount: discount is more than the bill amount'; end if;
  v_shares := public._share_discount(v_amounts, p_discount);

  -- ---- the customer. An unchanged customer keeps the state the bill was made with.
  if p_customer_id is distinct from v.customer_id then
    if p_customer_id is not null and not exists (select 1 from customers where id = p_customer_id and organization_id = v_org) then raise exception 'not_found: customer not found'; end if;
    select state into v_org_state from organizations where id = v_org;
    select state into v_state from customers where id = p_customer_id;
    v.is_inter_state := v_state is not null and v_org_state is not null and lower(trim(v_state)) <> lower(trim(v_org_state));
    v.place_of_supply := case when v_state is not null and v_org_state is not null then v_state else v_org_state end;
    v.bill_to := public._party_details('customer', p_customer_id);
  end if;

  -- ---- stock: only the difference, and what comes back first
  select jsonb_object_agg(product_id, d) into v_stock from (
    select product_id, sum(q)::int as d from (
      select product_id, quantity as q from sales_invoice_items where invoice_id = v.id
      union all select (x->>'product_id')::uuid, -((x->>'quantity')::int) from jsonb_array_elements(p_items) x) a
    group by product_id having sum(q) <> 0) b;
  if v_stock is not null then
    select id into v_wh from warehouses where organization_id = v_org and is_default limit 1;
    if v_wh is null then insert into warehouses (organization_id, name, is_default) values (v_org, 'Main Warehouse', true) returning id into v_wh; end if;
    for v_row in select key::uuid as pid, value::int as d from jsonb_each_text(v_stock) order by value::int desc, key loop
      perform public.adjust_stock(v_org, v_row.pid, v_wh, v_row.d, 'bill_edit', 'sales_invoice', v.id, 'Bill ' || v.invoice_number || ' corrected');
    end loop;
  end if;

  -- ---- save the lines
  delete from sales_invoice_items where invoice_id = v.id and id <> all (v_used);
  for v_row in select value as x, ordinality::int as idx from jsonb_array_elements(p_items) with ordinality loop
    v_net := v_amounts[v_row.idx] - v_shares[v_row.idx];
    v_tax := 2 * round((greatest(v_net, 0) * v_rate[v_row.idx] / (100 + v_rate[v_row.idx])) / 2);
    v_total_tax := v_total_tax + v_tax; v_total_taxable := v_total_taxable + v_net - v_tax;
    if v_item[v_row.idx] is null then
      insert into sales_invoice_items (invoice_id, product_id, quantity, unit_price, total, tax_rate, tax_amount, discount_amount, taxable_amount, price_mode)
      values (v.id, (v_row.x->>'product_id')::uuid, (v_row.x->>'quantity')::int, (v_row.x->>'unit_price')::numeric, v_amounts[v_row.idx], v_rate[v_row.idx], v_tax, v_shares[v_row.idx], v_net - v_tax, 'inclusive');
    else
      update sales_invoice_items set quantity = (v_row.x->>'quantity')::int, unit_price = (v_row.x->>'unit_price')::numeric, total = v_amounts[v_row.idx], tax_amount = v_tax, discount_amount = v_shares[v_row.idx], taxable_amount = v_net - v_tax
      where id = v_item[v_row.idx];
    end if;
  end loop;

  -- ---- money
  v_total := round(v_gross - p_discount);
  select coalesce(sum(amount), 0) into v_later from sales_payments where invoice_id = v.id;
  v_paid := trim_scale(round(coalesce(p_paid, 0), 2));
  if v_paid < 0 then raise exception 'invalid_amount: payment cannot be negative'; end if;
  v_back := greatest(v_paid + v_later - v_total, 0);
  if v_back > 0 and nullif(btrim(coalesce(p_money_back, '')), '') is null then raise exception 'edit_overpaid: % more was paid than the new total', v_back; end if;
  if v_back > 0 and lower(btrim(p_money_back)) !~ '^[a-z_]{2,20}$' then raise exception 'invalid_request: choose how the money was given back'; end if;
  -- a bill never says that more was paid at the counter than its total: the rest is a payment of the same moment
  v_extra := greatest(v_paid - v_total, 0);
  v_due := v_total - (v_paid + v_later - v_back);

  if v.customer_id is not null and v.amount_due <> 0 then
    update customers set pending_amount = greatest(coalesce(pending_amount, 0) - v.amount_due, 0) where id = v.customer_id;
  end if;
  if p_customer_id is not null and v_due <> 0 then
    update customers set pending_amount = coalesce(pending_amount, 0) + v_due where id = p_customer_id;
  end if;

  if v_extra > 0 then
    insert into sales_payments (organization_id, invoice_id, amount, payment_method, created_by, created_at) values (v_org, v.id, v_extra, v_method, auth.uid(), v.created_at) returning id into v_pay;
    v_id := public._post_journal(v_org, 'Payment received', 'sales_payment', v.id, jsonb_build_array(
      jsonb_build_object('account_code', public._money_account(v_method), 'debit', v_extra), jsonb_build_object('account_code', '1100', 'credit', v_extra)), 'salepay:' || v_pay::text);
    update journal_entries set entry_date = v_day where id = v_id and entry_date <> v_day;
  end if;
  if v_back > 0 then
    insert into sales_payments (organization_id, invoice_id, amount, payment_method, created_by) values (v_org, v.id, -v_back, lower(btrim(p_money_back)), auth.uid()) returning id into v_pay;
    perform public._post_journal(v_org, 'Money given back: bill ' || v.invoice_number || ' corrected', 'sales_payment', v.id, jsonb_build_array(
      jsonb_build_object('account_code', '1100', 'debit', v_back), jsonb_build_object('account_code', public._money_account(p_money_back), 'credit', v_back)), 'salepay:' || v_pay::text);
  end if;

  update sales_invoices set customer_id = p_customer_id, subtotal = v_gross, discount = p_discount, tax = v_total_tax, taxable_value = v_total_taxable, total = v_total, round_off = v_total - (v_gross - p_discount),
    amount_paid = v_total - v_due, amount_due = v_due, payment_method = v_method, place_of_supply = v.place_of_supply, is_inter_state = v.is_inter_state, bill_to = v.bill_to
  where id = v.id;

  v_new := public._bill_picture(v.id);
  if v_new = v_old then raise exception 'nothing_changed: nothing was changed on this bill'; end if;

  -- ---- the accounting entry of the sale: written again by the normal function, on the day of the bill
  select count(*) into v_entries from journal_entries where organization_id = v_org and reference_type = 'sales_invoice' and reference_id = v.id;
  if v_entries > 1 then raise exception 'bill_books: this bill has more than one accounting entry'; end if;
  select * into v_entry from journal_entries where organization_id = v_org and reference_type = 'sales_invoice' and reference_id = v.id;
  if v_entry.id is not null then
    select sum(l.debit) into v_ticked from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id where l.journal_entry_id = v_entry.id and a.code = '1010' and l.reconciled;
    delete from journal_entry_lines where journal_entry_id = v_entry.id;
    delete from journal_entries where id = v_entry.id;
  end if;
  v_id := public._post_sale_journal(v.id);
  update journal_entries set entry_date = coalesce(v_entry.entry_date, v_day), created_at = coalesce(v_entry.created_at, v.created_at), created_by = coalesce(v_entry.created_by, created_by) where id = v_id;
  if v_ticked is not null then -- already found on the bank statement: that amount may not change
    update journal_entry_lines l set reconciled = true from chart_of_accounts a where a.id = l.account_id and a.code = '1010' and l.journal_entry_id = v_id and l.debit = v_ticked;
    if not found then raise exception 'bank_ticked: this payment is ticked in Bank Reconciliation'; end if;
  end if;

  -- ---- keep the bill as it was, and write the history
  insert into bill_versions (organization_id, invoice_id, version, saved, reason, money_back, created_by, created_name)
  values (v_org, v.id, v_versions + 1, v_old, v_reason, v_back, auth.uid(),
    (select coalesce(nullif(btrim(full_name), ''), email) from org_members where organization_id = v_org and user_id = auth.uid()));
  for v_row in select * from (values ('total', 'bill_total'), ('discount', 'discount'), ('payment_method', 'payment_method'), ('amount_due', 'amount_due')) f(k, label) loop
    if v_old->v_row.k is distinct from v_new->v_row.k then v_changes := v_changes || jsonb_build_object('field', v_row.label, 'from', v_old->>v_row.k, 'to', v_new->>v_row.k); end if;
  end loop;
  if v_old->>'customer_id' is distinct from v_new->>'customer_id' then
    v_changes := v_changes || jsonb_build_object('field', 'customer', 'from', coalesce(v_old#>>'{customer,name}', 'Walk-in'), 'to', coalesce(v_new#>>'{customer,name}', 'Walk-in'));
  end if;
  if (select string_agg(concat(i->>'name', ' x', i->>'quantity', ' @', (i->>'unit_price')::numeric::float8), ', ') from jsonb_array_elements(v_old->'items') i)
     is distinct from (select string_agg(concat(i->>'name', ' x', i->>'quantity', ' @', (i->>'unit_price')::numeric::float8), ', ') from jsonb_array_elements(v_new->'items') i) then
    v_changes := v_changes || jsonb_build_object('field', 'items',
      'from', (select left(string_agg(concat(i->>'name', ' x', i->>'quantity', ' @', (i->>'unit_price')::numeric::float8), ', '), 300) from jsonb_array_elements(v_old->'items') i),
      'to', (select left(string_agg(concat(i->>'name', ' x', i->>'quantity', ' @', (i->>'unit_price')::numeric::float8), ', '), 300) from jsonb_array_elements(v_new->'items') i));
  end if;
  if v_back > 0 then v_changes := v_changes || jsonb_build_object('field', 'money_back', 'from', null, 'to', v_back); end if;
  perform public._log(v_org, 'corrected', 'bill', v.invoice_number, v_changes, v_reason);

  return jsonb_build_object('total', v_total, 'amount_due', v_due, 'money_back', v_back);
end;
$function$;

-- ---------------------------------------------------------------- backup and restore know the new table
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
    'warehouse_stock', 'stock_ledger', 'journal_entries', 'journal_entry_lines', 'opening_balances', 'period_locks',
    'cash_counts', 'cash_moves', 'bill_versions'];
$function$;

revoke execute on function public._share_discount(numeric[], numeric), public._bill_picture(uuid), public._restore_tables() from public, anon, authenticated;
revoke execute on function public.edit_sale(uuid, jsonb, uuid, numeric, text, numeric, text, int, text) from public, anon;
grant execute on function public.edit_sale(uuid, jsonb, uuid, numeric, text, numeric, text, int, text) to authenticated;

commit;

-- Check: table_ready = 1, function_ready = 1
select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'bill_versions' and c.relrowsecurity) as table_ready,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'edit_sale') as function_ready;
