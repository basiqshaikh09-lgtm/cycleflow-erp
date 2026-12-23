-- =====================================================================
-- CycleFlow: Cash and Bank kept apart in the books (23 Dec 2026)
--
-- Before: every payment (cash, UPI, card, bank transfer) was booked to 1000 Cash,
-- so the Cash Book never matched the cash drawer and Bank Reconciliation
-- never matched the bank statement.
-- After (for everything from now on):
--   cash (and 'credit' part-pay)  -> 1000 Cash
--   UPI, card, bank transfer, ... -> 1010 Bank (new account, created automatically)
-- for sales, money received later, purchases, payments to suppliers and expenses.
-- Bank Reconciliation now checks the Bank account. The Tally export already
-- split Cash and Bank this same way, so the books and Tally now agree.
-- Refunds on returns stay in Cash. Entries made BEFORE this file are not moved
-- (that is a separate, optional file). Safe to run more than once.
-- =====================================================================

begin;

-- which money account a payment method goes to (same rule as the Tally export)
create or replace function public._money_account(p_method text)
returns text
language sql
immutable
as $function$
  -- cash, or the part of a 'credit' (pay later) bill paid at the counter -> Cash; the rest -> Bank
  select case when lower(btrim(coalesce(p_method, ''))) in ('', 'cash', 'credit') then '1000' else '1010' end;
$function$;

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
    ('5100', 'Operating Expenses', 'expense')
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
      jsonb_build_object('account_code', public._money_account(inv.payment_method), 'debit', v_paid),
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

CREATE OR REPLACE FUNCTION public._post_purchase_journal(p_invoice_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      jsonb_build_object('account_code', public._money_account(inv.payment_method), 'credit', v_paid),
      jsonb_build_object('account_code', '2000', 'credit', inv.total - v_paid)
    ),
    'purchase:' || inv.id::text
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_sale_payment(p_invoice_id uuid, p_amount numeric, p_payment_method text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_amount_due numeric; v_customer_id uuid; v_customer_pending numeric; v_payment_id uuid;
begin
  select organization_id, amount_due, customer_id into v_org_id, v_amount_due, v_customer_id
  from sales_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot record payments';
  end if;
  if p_amount <= 0 then raise exception 'invalid_amount: payment amount must be positive'; end if;
  if p_amount > v_amount_due then raise exception 'overpayment: payment exceeds amount due'; end if;

  insert into sales_payments (organization_id, invoice_id, amount, payment_method, created_by)
  values (v_org_id, p_invoice_id, p_amount, p_payment_method, auth.uid())
  returning id into v_payment_id;

  update sales_invoices set amount_paid = amount_paid + p_amount, amount_due = amount_due - p_amount
  where id = p_invoice_id;

  if v_customer_id is not null then
    select pending_amount into v_customer_pending from customers where id = v_customer_id;
    update customers set pending_amount = greatest(coalesce(v_customer_pending, 0) - p_amount, 0)
    where id = v_customer_id;
  end if;

  perform public._post_journal(
    v_org_id, 'Payment received', 'sales_payment', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', public._money_account(p_payment_method), 'debit', p_amount),
      jsonb_build_object('account_code', '1100', 'credit', p_amount)
    ),
    'salepay:' || v_payment_id::text
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_purchase_payment(p_invoice_id uuid, p_amount numeric, p_payment_method text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_amount_due numeric; v_supplier_id uuid; v_supplier_outstanding numeric; v_payment_id uuid;
begin
  select organization_id, amount_due, supplier_id into v_org_id, v_amount_due, v_supplier_id
  from purchase_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot record payments';
  end if;
  if p_amount <= 0 then raise exception 'invalid_amount: payment amount must be positive'; end if;
  if p_amount > v_amount_due then raise exception 'overpayment: payment exceeds amount due'; end if;

  insert into purchase_payments (organization_id, invoice_id, amount, payment_method, created_by)
  values (v_org_id, p_invoice_id, p_amount, p_payment_method, auth.uid())
  returning id into v_payment_id;

  update purchase_invoices set amount_paid = amount_paid + p_amount, amount_due = amount_due - p_amount
  where id = p_invoice_id;

  if v_supplier_id is not null then
    select outstanding_amount into v_supplier_outstanding from suppliers where id = v_supplier_id;
    update suppliers set outstanding_amount = greatest(coalesce(v_supplier_outstanding, 0) - p_amount, 0)
    where id = v_supplier_id;
  end if;

  perform public._post_journal(
    v_org_id, 'Supplier payment', 'purchase_payment', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '2000', 'debit', p_amount),
      jsonb_build_object('account_code', public._money_account(p_payment_method), 'credit', p_amount)
    ),
    'purchasepay:' || v_payment_id::text
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.post_journal_entry(p_organization_id uuid, p_description text, p_reference_type text, p_reference_id uuid, p_lines jsonb, p_dedupe_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_method text; v_role text; v_existing uuid; v_amount numeric;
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
      select amount, payment_method into v_amount, v_method from expenses
      where id = p_reference_id and organization_id = p_organization_id;
      if found and coalesce(v_amount, 0) > 0 then
        return public._post_journal(
          p_organization_id, 'Expense', 'expense', p_reference_id,
          jsonb_build_array(
            jsonb_build_object('account_code', '5100', 'debit', v_amount),
            jsonb_build_object('account_code', public._money_account(v_method), 'credit', v_amount)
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
$function$;

create or replace function public.create_expense(
  p_organization_id uuid,
  p_category text,
  p_amount numeric,
  p_expense_date date,
  p_payment_method text default 'cash',
  p_description text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_category text := left(btrim(coalesce(p_category, '')), 60);
  v_amount numeric := round(coalesce(p_amount, 0), 2);
  v_category_id uuid; v_expense uuid; v_entry uuid;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can add expenses';
  end if;

  if p_idempotency_key is not null then
    select id into v_expense from expenses
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_expense is not null then return v_expense; end if;
  end if;

  if v_amount <= 0 or v_amount > 100000000 then
    raise exception 'invalid_amount: enter an amount above zero';
  end if;
  if p_expense_date is null or p_expense_date < date '2000-01-01'
     or p_expense_date > (now() at time zone public._org_tz(p_organization_id))::date + 1 then
    raise exception 'invalid_request: choose a valid expense date (not in the future)';
  end if;
  if v_category = '' then v_category := 'Miscellaneous'; end if;

  insert into expense_categories (organization_id, name) values (p_organization_id, v_category)
  on conflict (organization_id, name) do nothing;
  select id into v_category_id from expense_categories where organization_id = p_organization_id and name = v_category;

  insert into expenses (organization_id, category_id, amount, description, expense_date, payment_method, created_by, idempotency_key)
  values (p_organization_id, v_category_id, v_amount, nullif(left(btrim(coalesce(p_description, '')), 500), ''),
          p_expense_date, coalesce(nullif(btrim(p_payment_method), ''), 'cash'), auth.uid(), p_idempotency_key)
  returning id into v_expense;

  v_entry := public._post_journal(
    p_organization_id, 'Expense: ' || v_category, 'expense', v_expense,
    jsonb_build_array(
      jsonb_build_object('account_code', '5100', 'debit', v_amount),
      jsonb_build_object('account_code', public._money_account(p_payment_method), 'credit', v_amount)
    ),
    'expense:' || v_expense::text
  );
  update journal_entries set entry_date = p_expense_date where id = v_entry;

  return v_expense;
end;
$function$;

create or replace function public.get_bank_reconciliation(p_organization_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare v_cash uuid;
begin
  if not public._is_financial_member(p_organization_id) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the books';
  end if;

  select id into v_cash from chart_of_accounts where organization_id = p_organization_id and code = '1010';
  if v_cash is null then
    return jsonb_build_object('unreconciled_total', 0, 'unreconciled_count', 0, 'rows', '[]'::jsonb);
  end if;

  return (
    with lines as (
      select l.id, e.entry_date, e.created_at, e.description, l.debit, l.credit, l.reconciled
      from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id
      where l.account_id = v_cash and e.organization_id = p_organization_id
    ), shown as (
      select * from lines where not reconciled
      union all
      select * from (select * from lines where reconciled order by created_at desc, id desc limit 200) r
    )
    select jsonb_build_object(
      'unreconciled_total', (select coalesce(sum(debit - credit), 0) from lines where not reconciled),
      'unreconciled_count', (select count(*) from lines where not reconciled),
      'rows', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', id, 'date', entry_date, 'description', description,
                 'debit', debit, 'credit', credit, 'reconciled', reconciled)
               order by created_at desc, id desc) from shown), '[]'::jsonb)
    )
  );
end;
$function$;

revoke execute on function public._ensure_account(uuid, text) from public, anon, authenticated;
revoke execute on function public._post_sale_journal(uuid) from public, anon, authenticated;
revoke execute on function public._post_purchase_journal(uuid) from public, anon, authenticated;
grant execute on function public.record_sale_payment(uuid, numeric, text) to authenticated;
grant execute on function public.record_purchase_payment(uuid, numeric, text) to authenticated;
grant execute on function public.post_journal_entry(uuid, text, text, uuid, jsonb, text) to authenticated;
grant execute on function public.create_expense(uuid, text, numeric, date, text, text, text) to authenticated;
grant execute on function public.get_bank_reconciliation(uuid) to authenticated;

-- the Bank account for every shop that already has a chart of accounts
select public._ensure_account(o.id, '1010')
from organizations o
where exists (select 1 from chart_of_accounts a where a.organization_id = o.id);

commit;

-- Check: every shop now has a 1010 Bank account (bank_account = 1 for each shop with books)
select o.name as shop, count(a.id) filter (where a.code = '1010') as bank_account
from organizations o join chart_of_accounts a on a.organization_id = o.id
group by o.name order by o.name;
