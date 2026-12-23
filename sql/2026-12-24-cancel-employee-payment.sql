-- =====================================================================
-- CycleFlow: cancel a wrong salary, advance or bonus payment (24 Dec 2026)
-- Run AFTER 2026-12-24-salaries-attendance.sql.
--
-- Only owner and admin can cancel, and a reason must be given.
-- * The payment stays in the employee's history, marked Cancelled (who, when, why).
-- * It is removed from Expenses, so Profit & Loss and the Tally export are right.
-- * The books keep the original entry and get an opposite entry on the SAME date,
--   so Cash or Bank goes back to what it was.
-- * Cancelling a salary makes the advances it had cut "not yet cut" again.
-- * Refused if the advance was already cut by a salary (cancel that salary first),
--   or if the payment is ticked in Bank Reconciliation (untick it first).
-- To correct a payment: cancel it, then record the right one.
-- Safe to run more than once.
-- =====================================================================

begin;

alter table public.employee_payments add column if not exists cancelled_at timestamptz;
alter table public.employee_payments add column if not exists cancelled_by uuid;
alter table public.employee_payments add column if not exists cancel_reason text;

create or replace function public.cancel_employee_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v employee_payments%rowtype; v_entry uuid; v_date date; v_new uuid; v_lines jsonb;
  v_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  select * into v from employee_payments where id = p_payment_id for update;
  if v.id is null or not exists (select 1 from org_members where organization_id = v.organization_id and user_id = auth.uid()) then
    raise exception 'not_found: payment not found';
  end if;
  if not public.is_org_admin(v.organization_id) then
    raise exception 'not_authorized: only the owner or an admin can cancel a payment';
  end if;
  if v.cancelled_at is not null then return; end if;
  if length(v_reason) < 3 then raise exception 'reason_needed: write why this payment is cancelled'; end if;
  if v.kind = 'advance' and v.cut_by is not null then
    raise exception 'advance_already_cut: cancel the salary that cut this advance first';
  end if;

  select id, entry_date into v_entry, v_date from journal_entries
  where organization_id = v.organization_id and dedupe_key = 'expense:' || v.expense_id::text;
  if v_entry is null then raise exception 'not_found: accounting entry not found for this payment'; end if;
  if exists (select 1 from journal_entry_lines where journal_entry_id = v_entry and reconciled) then
    raise exception 'bank_ticked: untick this payment in Bank Reconciliation first';
  end if;

  -- the opposite entry: every debit becomes a credit and the other way round
  select jsonb_agg(jsonb_build_object('account_code', a.code, 'debit', l.credit, 'credit', l.debit))
  into v_lines
  from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
  where l.journal_entry_id = v_entry;
  v_new := public._post_journal(v.organization_id, 'Cancelled: ' || v.kind || ' payment (' || v_reason || ')',
    'expense_cancel', v.id, v_lines, 'expensecancel:' || v.expense_id::text);
  update journal_entries set entry_date = v_date where id = v_new;
  -- the two bank lines cancel out, so they don't wait in Bank Reconciliation
  update journal_entry_lines l set reconciled = true
  from chart_of_accounts a
  where a.id = l.account_id and a.code = '1010' and l.journal_entry_id in (v_entry, v_new);

  update employee_payments set cut_by = null where cut_by = v.id;
  update employee_payments
    set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = v_reason, expense_id = null
    where id = v.id;
  delete from expenses where id = v.expense_id;
end;
$function$;
revoke execute on function public.cancel_employee_payment(uuid, text) from public, anon;
grant execute on function public.cancel_employee_payment(uuid, text) to authenticated;

-- same as before, except a cancelled advance is never marked as cut
create or replace function public.record_employee_payment(
  p_organization_id uuid,
  p_employee_id uuid,
  p_kind text,
  p_amount numeric,
  p_pay_date date,
  p_payment_method text default 'cash',
  p_for_month date default null,
  p_note text default null,
  p_cut_advances boolean default true,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid; v_name text; v_exp uuid; v_category text; v_desc text; v_month date; v_amount numeric;
begin
  if not public._is_people_manager(p_organization_id) then
    raise exception 'not_authorized: only owners, admins and managers can pay employees';
  end if;
  if p_idempotency_key is not null then
    select id into v_id from employee_payments
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_id is not null then return v_id; end if;
  end if;
  select name into v_name from employees where id = p_employee_id and organization_id = p_organization_id;
  if v_name is null then raise exception 'not_found: employee not found in this shop'; end if;
  if p_kind not in ('salary', 'advance', 'bonus') then raise exception 'invalid_request: choose salary, advance or bonus'; end if;
  v_amount := round(coalesce(p_amount, 0), 2);
  if v_amount <= 0 or v_amount > 10000000 then raise exception 'invalid_amount: enter an amount above zero'; end if;
  v_month := case when p_kind = 'salary' then date_trunc('month', coalesce(p_for_month, p_pay_date))::date else null end;

  v_category := case p_kind when 'salary' then 'Salary' when 'advance' then 'Salary advance' else 'Staff bonus' end;
  v_desc := case p_kind when 'salary' then 'Salary' when 'advance' then 'Salary advance' else 'Bonus' end
    || ' - ' || v_name
    || coalesce(' (' || to_char(v_month, 'Mon YYYY') || ')', '')
    || coalesce(' - ' || nullif(btrim(p_note), ''), '');

  -- the expense and its accounting entry (checks the date is not in the future)
  v_exp := public.create_expense(p_organization_id, v_category, v_amount, p_pay_date,
             coalesce(nullif(btrim(p_payment_method), ''), 'cash'), left(v_desc, 300),
             case when p_idempotency_key is null then null else 'emp:' || p_idempotency_key end);

  insert into employee_payments (organization_id, employee_id, kind, amount, pay_date, for_month,
    payment_method, note, expense_id, idempotency_key, created_by)
  values (p_organization_id, p_employee_id, p_kind, v_amount, p_pay_date, v_month,
    coalesce(nullif(btrim(p_payment_method), ''), 'cash'), nullif(btrim(p_note), ''), v_exp, p_idempotency_key, auth.uid())
  returning id into v_id;

  if p_kind = 'salary' and coalesce(p_cut_advances, true) then
    update employee_payments set cut_by = v_id
    where employee_id = p_employee_id and kind = 'advance' and cut_by is null
      and cancelled_at is null and pay_date <= p_pay_date;
  end if;
  return v_id;
end;
$function$;
revoke execute on function public.record_employee_payment(uuid, uuid, text, numeric, date, text, date, text, boolean, text) from public, anon;
grant execute on function public.record_employee_payment(uuid, uuid, text, numeric, date, text, date, text, boolean, text) to authenticated;

commit;

-- Check: cancel_ready = 3
select count(*) as cancel_ready from information_schema.columns
where table_schema = 'public' and table_name = 'employee_payments' and column_name in ('cancelled_at', 'cancelled_by', 'cancel_reason');
