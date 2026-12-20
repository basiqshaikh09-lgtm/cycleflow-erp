-- =====================================================================
-- CycleFlow hardening patch (2026-12-09)
-- Safe to run more than once. Paste the WHOLE file into the Supabase
-- SQL editor and press Run. Do NOT run old versions of complete_sale
-- after this one.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. The shop's own time zone (falls back to India time if it is empty or wrong,
--    so a typo in Settings can never stop a sale from being saved)
-- ---------------------------------------------------------------------
create or replace function public._org_tz(p_org uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_tz text;
begin
  select nullif(trim(timezone), '') into v_tz from organizations where id = p_org;
  if v_tz is null then return 'Asia/Kolkata'; end if;
  begin
    perform now() at time zone v_tz;
  exception when others then
    return 'Asia/Kolkata';
  end;
  return v_tz;
end;
$$;

revoke execute on function public._org_tz(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Document numbers: members of that shop only, at most 16 characters
--    (GST Rule 46), and the month in the number follows the shop's own
--    time zone instead of server time.
-- ---------------------------------------------------------------------
create or replace function public.next_document_number(
  p_organization_id uuid,
  p_counter_type text,
  p_prefix text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint; v_tz text; v_prefix text;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  v_tz := public._org_tz(p_organization_id);
  -- PREFIX-YYYYMM-00001 is 13 characters plus the prefix; GST allows 16 in total
  v_prefix := left(coalesce(nullif(trim(p_prefix), ''), 'INV'), 3);

  insert into invoice_counters (organization_id, counter_type, next_value)
  values (p_organization_id, p_counter_type, 2)
  on conflict (organization_id, counter_type)
  do update set next_value = invoice_counters.next_value + 1
  returning next_value - 1 into v_next;

  return v_prefix || '-' || to_char(now() at time zone v_tz, 'YYYYMM') || '-' || lpad(v_next::text, 5, '0');
end;
$$;

grant execute on function public.next_document_number to authenticated;

-- ---------------------------------------------------------------------
-- 2. Journal safety: no negative amounts, and remember who posted
-- ---------------------------------------------------------------------
alter table journal_entries add column if not exists created_by uuid;

create or replace function public._post_journal(
  p_org uuid, p_description text, p_reference_type text, p_reference_id uuid,
  p_lines jsonb, p_dedupe_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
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

  insert into journal_entries (organization_id, description, reference_type, reference_id, dedupe_key, created_by)
  values (p_org, p_description, p_reference_type, p_reference_id, p_dedupe_key, auth.uid())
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
$$;

revoke execute on function public._post_journal(uuid, text, text, uuid, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. The books are written INSIDE the sale / purchase itself, from what
--    the database saved, so a dropped connection can never leave a sale
--    without its accounting entry. (The app still asks to post it again
--    afterwards; the repeat is recognised and ignored.)
-- ---------------------------------------------------------------------
create or replace function public._post_sale_journal(p_invoice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare inv sales_invoices%rowtype; v_tax numeric; v_cost numeric; v_paid numeric;
begin
  select * into inv from sales_invoices where id = p_invoice_id;
  if not found then raise exception 'not_found: invoice not found'; end if;

  v_tax := least(greatest(coalesce(inv.tax, 0), 0), inv.total);
  -- only what was paid when the bill was made; later payments post their own entries
  v_paid := least(greatest(inv.amount_paid - coalesce((select sum(amount) from sales_payments where invoice_id = inv.id), 0), 0), inv.total);
  select coalesce(sum(i.quantity * coalesce(p.purchase_price, 0)), 0) into v_cost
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
$$;

create or replace function public._post_purchase_journal(p_invoice_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare inv purchase_invoices%rowtype; v_tax numeric; v_paid numeric;
begin
  select * into inv from purchase_invoices where id = p_invoice_id;
  if not found then raise exception 'not_found: purchase bill not found'; end if;

  v_tax := least(greatest(coalesce(inv.tax, 0), 0), inv.total);
  -- only what was paid when the bill was entered; later payments post their own entries
  v_paid := least(greatest(inv.amount_paid - coalesce((select sum(amount) from purchase_payments where invoice_id = inv.id), 0), 0), inv.total);

  return public._post_journal(
    inv.organization_id, 'Purchase invoice', 'purchase_invoice', inv.id,
    jsonb_build_array(
      jsonb_build_object('account_code', '1200', 'debit', inv.total - v_tax),
      jsonb_build_object('account_code', '1300', 'debit', v_tax),
      jsonb_build_object('account_code', '1000', 'credit', v_paid),
      jsonb_build_object('account_code', '2000', 'credit', inv.total - v_paid)
    ),
    'purchase:' || inv.id::text
  );
end;
$$;

revoke execute on function public._post_sale_journal(uuid) from public, anon, authenticated;
revoke execute on function public._post_purchase_journal(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. complete_sale: fair discount sharing (never a negative line), and
--    the accounting entry saved in the same step.
--    Whole-rupee shares by the largest-remainder method; GST per line is
--    still an even whole number (CGST = SGST).
-- ---------------------------------------------------------------------
create or replace function public.complete_sale(
  p_organization_id uuid, p_customer_id uuid, p_items jsonb, p_discount numeric,
  p_payment_method text, p_amount_paid numeric,
  p_idempotency_key text default null, p_override_tax_percent numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gross numeric := 0; v_gross_paise numeric := 0; v_total_tax numeric := 0; v_total_taxable numeric := 0;
  v_exact numeric; v_rounded_total numeric; v_round_off numeric; v_paid numeric; v_amount_due numeric;
  v_invoice_id uuid; v_invoice_number text; v_warehouse_id uuid;
  v_row record; v_item jsonb; v_count int; v_share numeric;
  v_customer_pending numeric;
  v_org_state text; v_invoice_prefix text; v_customer_state text; v_is_inter_state boolean; v_place_of_supply text;
  v_line_gross numeric; v_net numeric; v_rate numeric; v_line_tax numeric; v_taxable numeric; v_product_gst_rate numeric;
  v_amounts numeric[] := '{}'; v_shares numeric[] := '{}'; v_rems numeric[] := '{}';
  v_i int; v_left numeric; v_pick int; v_best numeric; v_num numeric;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  if p_override_tax_percent is not null and p_override_tax_percent not in (0, 5, 18, 40) then
    raise exception 'invalid_tax_rate: % is not a valid GST rate', p_override_tax_percent;
  end if;

  p_discount := round(coalesce(p_discount, 0));
  p_amount_paid := coalesce(p_amount_paid, 0);
  if p_discount < 0 then raise exception 'invalid_discount: discount cannot be negative'; end if;
  if p_amount_paid < 0 then raise exception 'invalid_amount: payment cannot be negative'; end if;

  if p_idempotency_key is not null then
    select id into v_invoice_id from sales_invoices
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_invoice_id is not null then return v_invoice_id; end if;
  end if;

  if p_customer_id is not null and not exists (
    select 1 from customers where id = p_customer_id and organization_id = p_organization_id
  ) then
    raise exception 'not_found: customer not found';
  end if;

  select state, invoice_prefix into v_org_state, v_invoice_prefix from organizations where id = p_organization_id;
  v_invoice_prefix := coalesce(v_invoice_prefix, 'INV');

  if p_customer_id is not null then
    select state into v_customer_state from customers where id = p_customer_id;
  end if;
  if v_customer_state is not null and v_org_state is not null then
    v_is_inter_state := lower(trim(v_customer_state)) <> lower(trim(v_org_state));
    v_place_of_supply := v_customer_state;
  else
    v_is_inter_state := false;
    v_place_of_supply := v_org_state;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_request: the bill has no items';
  end if;
  v_count := jsonb_array_length(p_items);
  if v_count = 0 then raise exception 'invalid_request: the bill has no items'; end if;

  -- amount of every line (price includes GST)
  for v_row in select value, ordinality as idx from jsonb_array_elements(p_items) with ordinality
  loop
    if (v_row.value->>'quantity')::int is null or (v_row.value->>'quantity')::int <= 0 then
      raise exception 'invalid_quantity: quantity must be positive';
    end if;
    if (v_row.value->>'unit_price')::numeric is null or (v_row.value->>'unit_price')::numeric < 0 then
      raise exception 'invalid_price: price cannot be negative';
    end if;
    v_amounts[v_row.idx] := (v_row.value->>'quantity')::int * (v_row.value->>'unit_price')::numeric;
    v_gross := v_gross + v_amounts[v_row.idx];
    v_gross_paise := v_gross_paise + round(v_amounts[v_row.idx] * 100);
  end loop;

  if p_discount > v_gross then
    raise exception 'invalid_discount: discount is more than the bill amount';
  end if;

  -- share the bill discount over the lines in whole rupees (largest remainder first)
  for v_i in 1..v_count loop v_shares[v_i] := 0; v_rems[v_i] := 0; end loop;
  if p_discount > 0 and v_gross_paise > 0 then
    v_left := p_discount;
    for v_i in 1..v_count loop
      v_num := p_discount * round(v_amounts[v_i] * 100);
      v_shares[v_i] := div(v_num, v_gross_paise);
      v_rems[v_i] := mod(v_num, v_gross_paise);
      v_left := v_left - v_shares[v_i];
    end loop;
    while v_left > 0 loop
      v_pick := null; v_best := -1;
      for v_i in 1..v_count loop
        if v_rems[v_i] > v_best and v_shares[v_i] + 1 <= v_amounts[v_i] then v_pick := v_i; v_best := v_rems[v_i]; end if;
      end loop;
      if v_pick is null then
        for v_i in 1..v_count loop
          if v_rems[v_i] > v_best then v_pick := v_i; v_best := v_rems[v_i]; end if;
        end loop;
      end if;
      if v_pick is null then v_pick := 1; end if;
      v_shares[v_pick] := v_shares[v_pick] + 1;
      v_rems[v_pick] := -1;
      v_left := v_left - 1;
    end loop;
  end if;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  v_invoice_number := public.next_document_number(p_organization_id, 'sales_invoice', v_invoice_prefix);

  insert into sales_invoices (
    organization_id, invoice_number, customer_id, type,
    subtotal, discount, tax, total, amount_paid, amount_due,
    payment_method, created_by, idempotency_key, place_of_supply, is_inter_state, round_off
  ) values (
    p_organization_id, v_invoice_number, p_customer_id, 'invoice',
    v_gross, p_discount, 0, 0, 0, 0,
    p_payment_method, auth.uid(), p_idempotency_key, v_place_of_supply, v_is_inter_state, 0
  )
  returning id into v_invoice_id;

  for v_row in select value, ordinality as idx from jsonb_array_elements(p_items) with ordinality
  loop
    v_item := v_row.value;
    v_line_gross := v_amounts[v_row.idx];
    v_share := v_shares[v_row.idx];
    v_net := v_line_gross - v_share;

    if p_override_tax_percent is not null then
      v_rate := p_override_tax_percent;
    else
      select gst_rate into v_product_gst_rate from products
      where id = (v_item->>'product_id')::uuid and organization_id = p_organization_id;
      v_rate := coalesce(v_product_gst_rate, 18);
    end if;

    v_line_tax := 2 * round((greatest(v_net, 0) * v_rate / (100 + v_rate)) / 2);
    v_taxable := v_net - v_line_tax;
    v_total_tax := v_total_tax + v_line_tax;
    v_total_taxable := v_total_taxable + v_taxable;

    insert into sales_invoice_items (
      invoice_id, product_id, quantity, unit_price, total,
      tax_rate, tax_amount, discount_amount, taxable_amount, price_mode
    ) values (
      v_invoice_id, (v_item->>'product_id')::uuid, (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric, v_line_gross,
      v_rate, v_line_tax, v_share, v_taxable, 'inclusive'
    );

    perform public.adjust_stock(p_organization_id, (v_item->>'product_id')::uuid, v_warehouse_id,
      -((v_item->>'quantity')::int), 'sale', 'sales_invoice', v_invoice_id, null);
  end loop;

  v_exact := v_gross - p_discount;
  v_rounded_total := round(v_exact);
  v_round_off := v_rounded_total - v_exact;
  v_paid := least(p_amount_paid, v_rounded_total);
  v_amount_due := v_rounded_total - v_paid;

  update sales_invoices
  set tax = v_total_tax, taxable_value = v_total_taxable, total = v_rounded_total,
      amount_paid = v_paid, amount_due = v_amount_due, round_off = v_round_off
  where id = v_invoice_id;

  if p_customer_id is not null and v_amount_due > 0 then
    select pending_amount into v_customer_pending from customers where id = p_customer_id;
    update customers set pending_amount = coalesce(v_customer_pending, 0) + v_amount_due where id = p_customer_id;
  end if;

  perform public._post_sale_journal(v_invoice_id);

  return v_invoice_id;
end;
$$;

grant execute on function public.complete_sale to authenticated;

-- ---------------------------------------------------------------------
-- 5. complete_purchase: same, accounting saved in the same step
-- ---------------------------------------------------------------------
create or replace function public.complete_purchase(
  p_organization_id uuid, p_supplier_id uuid, p_items jsonb, p_discount numeric,
  p_payment_method text, p_amount_paid numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subtotal numeric := 0; v_total_tax numeric := 0; v_after_discount numeric; v_total numeric;
  v_rounded_total numeric; v_round_off numeric;
  v_amount_due numeric; v_invoice_id uuid; v_invoice_number text; v_warehouse_id uuid;
  v_item jsonb; v_supplier_outstanding numeric;
  v_line_subtotal numeric; v_line_discount_share numeric; v_line_taxable numeric;
  v_line_rate numeric; v_line_tax numeric; v_product_gst_rate numeric;
  v_org_state text; v_supplier_state text; v_is_inter_state boolean; v_place_of_supply text;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  p_discount := round(coalesce(p_discount, 0));
  p_amount_paid := coalesce(p_amount_paid, 0);
  if p_discount < 0 then raise exception 'invalid_discount: discount cannot be negative'; end if;
  if p_amount_paid < 0 then raise exception 'invalid_amount: payment cannot be negative'; end if;

  if p_supplier_id is not null and not exists (
    select 1 from suppliers where id = p_supplier_id and organization_id = p_organization_id
  ) then
    raise exception 'not_found: supplier not found';
  end if;

  select state into v_org_state from organizations where id = p_organization_id;
  if p_supplier_id is not null then
    select state into v_supplier_state from suppliers where id = p_supplier_id;
  end if;
  if v_supplier_state is not null and v_org_state is not null then
    v_is_inter_state := lower(trim(v_supplier_state)) <> lower(trim(v_org_state));
    v_place_of_supply := v_supplier_state;
  else
    v_is_inter_state := false;
    v_place_of_supply := v_org_state;
  end if;

  select coalesce(sum((elem->>'quantity')::int * (elem->>'unit_cost')::numeric), 0)
  into v_subtotal from jsonb_array_elements(p_items) elem;

  if p_discount > v_subtotal then
    raise exception 'invalid_discount: discount is more than the bill amount';
  end if;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  v_invoice_number := public.next_document_number(p_organization_id, 'purchase_invoice', 'PUR');

  insert into purchase_invoices (
    organization_id, invoice_number, supplier_id, subtotal, discount, tax, total,
    amount_paid, amount_due, payment_method, created_by, place_of_supply, is_inter_state, round_off
  ) values (
    p_organization_id, v_invoice_number, p_supplier_id, v_subtotal, p_discount, 0, 0,
    0, 0, p_payment_method, auth.uid(), v_place_of_supply, v_is_inter_state, 0
  )
  returning id into v_invoice_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if (v_item->>'quantity')::int <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;
    if (v_item->>'unit_cost')::numeric < 0 then raise exception 'invalid_price: price cannot be negative'; end if;

    v_line_subtotal := (v_item->>'quantity')::int * (v_item->>'unit_cost')::numeric;
    v_line_discount_share := case when v_subtotal > 0 then p_discount * (v_line_subtotal / v_subtotal) else 0 end;
    v_line_taxable := v_line_subtotal - v_line_discount_share;

    if (v_item->>'gst_rate') is not null then
      v_line_rate := (v_item->>'gst_rate')::numeric;
      if v_line_rate not in (0, 5, 18, 40) then
        raise exception 'invalid_tax_rate: % is not a valid GST rate', v_line_rate;
      end if;
    else
      select gst_rate into v_product_gst_rate from products
      where id = (v_item->>'product_id')::uuid and organization_id = p_organization_id;
      v_line_rate := coalesce(v_product_gst_rate, 18);
    end if;

    v_line_tax := round((v_line_taxable * v_line_rate) / 100);
    v_total_tax := v_total_tax + v_line_tax;

    insert into purchase_invoice_items (purchase_invoice_id, product_id, quantity, unit_cost, total, tax_rate, tax_amount)
    values (v_invoice_id, (v_item->>'product_id')::uuid, (v_item->>'quantity')::int,
      (v_item->>'unit_cost')::numeric, v_line_subtotal, v_line_rate, v_line_tax);

    perform public.adjust_stock(p_organization_id, (v_item->>'product_id')::uuid, v_warehouse_id,
      (v_item->>'quantity')::int, 'purchase', 'purchase_invoice', v_invoice_id, null);
  end loop;

  v_after_discount := v_subtotal - p_discount;
  v_total := v_after_discount + v_total_tax;
  v_rounded_total := round(v_total);
  v_round_off := v_rounded_total - v_total;

  if p_amount_paid > v_rounded_total then
    raise exception 'overpayment: payment exceeds the bill total';
  end if;
  v_amount_due := v_rounded_total - p_amount_paid;

  update purchase_invoices
  set tax = v_total_tax, total = v_rounded_total, amount_paid = p_amount_paid,
      amount_due = v_amount_due, round_off = v_round_off
  where id = v_invoice_id;

  if p_supplier_id is not null and v_amount_due > 0 then
    select outstanding_amount into v_supplier_outstanding from suppliers where id = p_supplier_id;
    update suppliers set outstanding_amount = coalesce(v_supplier_outstanding, 0) + v_amount_due where id = p_supplier_id;
  end if;

  perform public._post_purchase_journal(v_invoice_id);

  return v_invoice_id;
end;
$$;

grant execute on function public.complete_purchase to authenticated;

-- ---------------------------------------------------------------------
-- 6. Write-off: the GST part is a whole rupee amount like everywhere else
-- ---------------------------------------------------------------------
create or replace function public.write_off_sale_balance(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid; v_amount_due numeric; v_customer_id uuid; v_customer_pending numeric;
  v_tax numeric; v_total numeric; v_gst_part numeric; v_rev_part numeric;
begin
  select organization_id, amount_due, customer_id, tax, total
  into v_org_id, v_amount_due, v_customer_id, v_tax, v_total
  from sales_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot write off balances';
  end if;
  if v_amount_due <= 0 then raise exception 'invalid_amount: nothing is due on this invoice'; end if;

  update sales_invoices set written_off = written_off + v_amount_due, amount_due = 0
  where id = p_invoice_id;

  if v_customer_id is not null then
    select pending_amount into v_customer_pending from customers where id = v_customer_id;
    update customers set pending_amount = greatest(coalesce(v_customer_pending, 0) - v_amount_due, 0)
    where id = v_customer_id;
  end if;

  v_gst_part := case when v_total > 0 then least(v_amount_due, round(v_amount_due * v_tax / v_total)) else 0 end;
  v_rev_part := v_amount_due - v_gst_part;

  perform public._post_journal(
    v_org_id, 'Balance written off as discount', 'sales_invoice_writeoff', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '4000', 'debit', v_rev_part),
      jsonb_build_object('account_code', '2100', 'debit', v_gst_part),
      jsonb_build_object('account_code', '1100', 'credit', v_amount_due)
    ),
    'writeoff:' || p_invoice_id::text
  );
end;
$$;

grant execute on function public.write_off_sale_balance to authenticated;

-- ---------------------------------------------------------------------
-- 7. Dashboard revenue and Profit & Loss now take returns into account
--    (and are added up by the database, so they stay right past 1,000 rows)
-- ---------------------------------------------------------------------
create or replace function public.get_dashboard_stats(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_tz text; v_today_start timestamptz; v_30 timestamptz := now() - interval '30 days'; r jsonb;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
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
$$;

grant execute on function public.get_dashboard_stats to authenticated;

create or replace function public.get_profit_loss(
  p_organization_id uuid, p_from date default null, p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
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

  select coalesce(sum(i.quantity * coalesce(p.purchase_price, 0)), 0) into v_cogs
  from sales_invoice_items i
  join sales_invoices s on s.id = i.invoice_id
  left join products p on p.id = i.product_id
  where s.organization_id = p_organization_id and s.type = 'invoice' and s.created_at >= v_start and s.created_at < v_end;

  select coalesce(sum(ci.quantity * coalesce(p.purchase_price, 0)), 0) into v_returned_cost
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
    'expenses_total', v_expenses_total
  );
end;
$$;

grant execute on function public.get_profit_loss to authenticated;

-- ---------------------------------------------------------------------
-- 8. Manual accounting entries are for the people who handle the books.
--    Entries that belong to a saved sale, purchase or expense are always
--    rebuilt from that saved record (never from what the browser sends),
--    so every role can still sell, buy and add expenses exactly as before.
-- ---------------------------------------------------------------------
create or replace function public.post_journal_entry(
  p_organization_id uuid, p_description text, p_reference_type text, p_reference_id uuid,
  p_lines jsonb, p_dedupe_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_role text; v_existing uuid; v_amount numeric;
begin
  select role into v_role from org_members
  where organization_id = p_organization_id and user_id = auth.uid()
  limit 1;
  if v_role is null then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  -- repeating something that is already posted is harmless
  if p_dedupe_key is not null then
    select id into v_existing from journal_entries
    where organization_id = p_organization_id and dedupe_key = p_dedupe_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  if p_reference_id is not null then
    if p_reference_type = 'sales_invoice' and exists (
      select 1 from sales_invoices
      where id = p_reference_id and organization_id = p_organization_id and type = 'invoice'
    ) then
      return public._post_sale_journal(p_reference_id);
    end if;

    if p_reference_type = 'purchase_invoice' and exists (
      select 1 from purchase_invoices where id = p_reference_id and organization_id = p_organization_id
    ) then
      return public._post_purchase_journal(p_reference_id);
    end if;

    if p_reference_type = 'expense' then
      select amount into v_amount from expenses
      where id = p_reference_id and organization_id = p_organization_id;
      if found and coalesce(v_amount, 0) > 0 then
        return public._post_journal(
          p_organization_id, 'Expense', 'expense', p_reference_id,
          jsonb_build_array(
            jsonb_build_object('account_code', '5100', 'debit', v_amount),
            jsonb_build_object('account_code', '1000', 'credit', v_amount)
          ),
          'expense:' || p_reference_id::text
        );
      end if;
    end if;
  end if;

  if v_role not in ('owner', 'admin', 'manager', 'accountant') then
    raise exception 'not_authorized: your role cannot post manual accounting entries';
  end if;

  return public._post_journal(
    p_organization_id, p_description, p_reference_type, p_reference_id, p_lines, p_dedupe_key
  );
end;
$$;

grant execute on function public.post_journal_entry to authenticated;

-- ---------------------------------------------------------------------
-- 9. Mechanics can use stock (sell, use parts) but cannot add stock
-- ---------------------------------------------------------------------
create or replace function public.adjust_stock(
  p_organization_id uuid, p_product_id uuid, p_warehouse_id uuid, p_delta int, p_type text,
  p_reference_type text default null, p_reference_id uuid default null, p_notes text default null
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_qty int; v_new_warehouse_qty int; v_new_total int;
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
  );

  return v_new_total;
end;
$$;

grant execute on function public.adjust_stock to authenticated;

-- ---------------------------------------------------------------------
-- 10. Everything the Tally export needs, in one call (added up by the
--     database, so it stays right with thousands of bills)
-- ---------------------------------------------------------------------
create or replace function public.get_tally_export(
  p_organization_id uuid, p_from date, p_to date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz text; v_org jsonb;
  v_sales jsonb; v_returns jsonb; v_receipts jsonb; v_writeoffs jsonb;
  v_purchases jsonb; v_payments jsonb; v_expenses jsonb; v_parties jsonb;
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
    from jsonb_array_elements(v_sales || v_returns || v_receipts || v_writeoffs || v_purchases || v_payments) e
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
    'purchases', v_purchases, 'payments', v_payments, 'expenses', v_expenses, 'parties', v_parties
  );
end;
$$;

grant execute on function public.get_tally_export to authenticated;

-- ---------------------------------------------------------------------
-- 11. GST report: added up by the database, returns (credit notes) included,
--     the period follows the shop's own time zone
-- ---------------------------------------------------------------------
create or replace function public.get_gst_report(
  p_organization_id uuid, p_from date, p_to date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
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
    )
  ) into r;

  return r;
end;
$$;

grant execute on function public.get_gst_report to authenticated;
