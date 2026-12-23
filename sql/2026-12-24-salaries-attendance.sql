-- =====================================================================
-- CycleFlow: employee salaries, advances, bonuses and attendance (24 Dec 2026)
-- Run AFTER 2026-12-23-cash-and-bank.sql.
--
-- * Each employee gets a pay type (monthly salary or daily wage) and a rate.
-- * Attendance: owner/admin/manager mark Present / Absent / Half day / Leave per day.
-- * Payments: Salary, Advance or Bonus. Each one is saved as an expense too
--   (categories "Salary", "Salary advance", "Staff bonus") in the same step, so it
--   appears in Expenses, Profit & Loss, Cash Book / Bank and the Tally export
--   with nothing else changed. Cash goes to Cash; UPI/card/bank to Bank.
-- * Advances: an advance is money already paid, so the owner pays the rest at
--   month end. When a salary is recorded, the advances not yet cut are marked as
--   cut by that salary (the screen shows them first).
-- * Only owner, admin and manager can see or change pay, attendance and payments.
--   Also fixed: any member (even staff) could add, change or delete employees;
--   now only owner, admin and manager can.
-- Safe to run more than once.
-- =====================================================================

begin;

create or replace function public._is_people_manager(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from org_members
    where organization_id = p_org and user_id = auth.uid() and role in ('owner', 'admin', 'manager'));
$function$;
revoke execute on function public._is_people_manager(uuid) from public, anon;
grant execute on function public._is_people_manager(uuid) to authenticated;

-- employees: everyone in the shop can still SEE the list (repairs pick a mechanic),
-- but only owner/admin/manager can add, change or remove
drop policy if exists "members can insert employees" on public.employees;
drop policy if exists "members can update employees" on public.employees;
drop policy if exists "members can delete employees" on public.employees;
drop policy if exists "managers can insert employees" on public.employees;
drop policy if exists "managers can update employees" on public.employees;
drop policy if exists "managers can delete employees" on public.employees;
create policy "managers can insert employees" on public.employees
  for insert to authenticated with check (public._is_people_manager(organization_id));
create policy "managers can update employees" on public.employees
  for update to authenticated using (public._is_people_manager(organization_id))
  with check (public._is_people_manager(organization_id));
create policy "managers can delete employees" on public.employees
  for delete to authenticated using (public._is_people_manager(organization_id));

-- pay settings ---------------------------------------------------------------
create table if not exists public.employee_pay (
  employee_id uuid primary key references public.employees(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pay_type text not null default 'monthly' check (pay_type in ('monthly', 'daily')),
  pay_rate numeric(12,2) not null default 0 check (pay_rate >= 0),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.employee_pay enable row level security;
drop policy if exists "managers can view pay" on public.employee_pay;
create policy "managers can view pay" on public.employee_pay
  for select to authenticated using (public._is_people_manager(organization_id));

-- attendance -----------------------------------------------------------------
create table if not exists public.employee_attendance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  day date not null,
  status text not null check (status in ('present', 'absent', 'half_day', 'leave')),
  marked_by uuid,
  marked_at timestamptz not null default now(),
  unique (employee_id, day)
);
create index if not exists employee_attendance_org_day on public.employee_attendance (organization_id, day);
alter table public.employee_attendance enable row level security;
drop policy if exists "managers can view attendance" on public.employee_attendance;
create policy "managers can view attendance" on public.employee_attendance
  for select to authenticated using (public._is_people_manager(organization_id));

-- payments -------------------------------------------------------------------
create table if not exists public.employee_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  kind text not null check (kind in ('salary', 'advance', 'bonus')),
  amount numeric(12,2) not null check (amount > 0),
  pay_date date not null,
  for_month date,
  payment_method text not null default 'cash',
  note text,
  expense_id uuid references public.expenses(id),
  cut_by uuid references public.employee_payments(id),
  idempotency_key text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists employee_payments_idem on public.employee_payments (organization_id, idempotency_key);
create index if not exists employee_payments_emp on public.employee_payments (employee_id, pay_date);
alter table public.employee_payments enable row level security;
drop policy if exists "managers can view employee payments" on public.employee_payments;
create policy "managers can view employee payments" on public.employee_payments
  for select to authenticated using (public._is_people_manager(organization_id));

-- the app may only read these tables (and only rows RLS allows); all changes go through the functions below
revoke all on table public.employee_pay, public.employee_attendance, public.employee_payments from anon, authenticated;
grant select on table public.employee_pay, public.employee_attendance, public.employee_payments to authenticated;

-- set pay type and rate --------------------------------------------------------
create or replace function public.set_employee_pay(p_employee_id uuid, p_pay_type text, p_pay_rate numeric)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_org uuid;
begin
  select organization_id into v_org from employees where id = p_employee_id;
  if v_org is null then raise exception 'not_found: employee not found'; end if;
  if not public._is_people_manager(v_org) then
    raise exception 'not_authorized: only owners, admins and managers can set pay';
  end if;
  if p_pay_type not in ('monthly', 'daily') then raise exception 'invalid_request: pay type must be monthly or daily'; end if;
  if p_pay_rate is null or p_pay_rate < 0 or p_pay_rate > 10000000 then raise exception 'invalid_amount: enter a valid pay amount'; end if;
  insert into employee_pay (employee_id, organization_id, pay_type, pay_rate, updated_by, updated_at)
  values (p_employee_id, v_org, p_pay_type, round(p_pay_rate, 2), auth.uid(), now())
  on conflict (employee_id) do update
    set pay_type = excluded.pay_type, pay_rate = excluded.pay_rate, updated_by = excluded.updated_by, updated_at = now();
end;
$function$;

-- mark attendance for one day: entries = [{"employee_id": "...", "status": "present"}, ...]
-- status "" or null clears that day for the employee
create or replace function public.mark_attendance(p_organization_id uuid, p_day date, p_entries jsonb)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_today date; e jsonb; v_emp uuid; v_status text; n int := 0;
begin
  if not public._is_people_manager(p_organization_id) then
    raise exception 'not_authorized: only owners, admins and managers can mark attendance';
  end if;
  v_today := (now() at time zone public._org_tz(p_organization_id))::date;
  if p_day is null or p_day > v_today or p_day < v_today - 400 then
    raise exception 'invalid_request: choose a date that is not in the future (and within the last year)';
  end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 500 then
    raise exception 'invalid_request: attendance list is not valid';
  end if;
  for e in select * from jsonb_array_elements(p_entries) loop
    v_emp := (e->>'employee_id')::uuid;
    v_status := nullif(btrim(coalesce(e->>'status', '')), '');
    if not exists (select 1 from employees where id = v_emp and organization_id = p_organization_id) then
      raise exception 'not_found: employee not found in this shop';
    end if;
    if v_status is null then
      delete from employee_attendance where employee_id = v_emp and day = p_day;
    else
      if v_status not in ('present', 'absent', 'half_day', 'leave') then
        raise exception 'invalid_request: unknown attendance status %', v_status;
      end if;
      insert into employee_attendance (organization_id, employee_id, day, status, marked_by, marked_at)
      values (p_organization_id, v_emp, p_day, v_status, auth.uid(), now())
      on conflict (employee_id, day) do update
        set status = excluded.status, marked_by = excluded.marked_by, marked_at = now();
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$function$;

-- pay a salary, advance or bonus (saved as an expense in the same step)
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
    where employee_id = p_employee_id and kind = 'advance' and cut_by is null and pay_date <= p_pay_date;
  end if;
  return v_id;
end;
$function$;

revoke execute on function public.set_employee_pay(uuid, text, numeric) from public, anon;
revoke execute on function public.mark_attendance(uuid, date, jsonb) from public, anon;
revoke execute on function public.record_employee_payment(uuid, uuid, text, numeric, date, text, date, text, boolean, text) from public, anon;
grant execute on function public.set_employee_pay(uuid, text, numeric) to authenticated;
grant execute on function public.mark_attendance(uuid, date, jsonb) to authenticated;
grant execute on function public.record_employee_payment(uuid, uuid, text, numeric, date, text, date, text, boolean, text) to authenticated;

commit;

-- Check: the three new tables exist with row-level security on (3 rows, all true)
select c.relname as table_name, c.relrowsecurity as protected
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('employee_pay', 'employee_attendance', 'employee_payments')
order by 1;
