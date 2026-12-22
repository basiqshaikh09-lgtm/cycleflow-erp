-- =====================================================================
-- CycleFlow: an expense and its accounting entry are saved together
-- (22 Dec 2026)
--
-- Before: the app saved the expense, then posted its accounting entry in a
-- second step. If that second step failed, the expense existed but the books
-- (Cash Book, Trial Balance, Balance Sheet) did not show it.
-- After:
--  * create_expense() saves the expense AND posts Expenses (5100) Dr / Cash (1000) Cr
--    in one step: both happen or neither does. Pressing Save twice saves once.
--  * the entry is dated on the expense's own date (not the day it was typed in)
--  * expenses can only be added through this function
--  * repair: any past expense without an accounting entry gets one now,
--    dated on its expense date
-- Only owners, admins, managers and accountants can add expenses (as before).
-- Safe to run more than once.
-- =====================================================================

begin;

alter table public.expenses add column if not exists idempotency_key text;
create unique index if not exists idx_expenses_idempotency
  on public.expenses (organization_id, idempotency_key) where idempotency_key is not null;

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
      jsonb_build_object('account_code', '1000', 'credit', v_amount)
    ),
    'expense:' || v_expense::text
  );
  update journal_entries set entry_date = p_expense_date where id = v_entry;

  return v_expense;
end;
$function$;

revoke execute on function public.create_expense(uuid, text, numeric, date, text, text, text) from public, anon;
grant execute on function public.create_expense(uuid, text, numeric, date, text, text, text) to authenticated;

-- expenses can now only be added through create_expense()
drop policy if exists "members can insert expenses" on public.expenses;

-- repair: past expenses that never got an accounting entry
do $repair$
declare r record; v_entry uuid; n int := 0;
begin
  for r in
    select e.id, e.organization_id, e.amount, e.expense_date, coalesce(c.name, 'Uncategorized') as category
    from expenses e
    left join expense_categories c on c.id = e.category_id
    where coalesce(e.amount, 0) > 0
      and not exists (select 1 from journal_entries j
                      where j.organization_id = e.organization_id and j.dedupe_key = 'expense:' || e.id::text)
  loop
    v_entry := public._post_journal(
      r.organization_id, 'Expense: ' || r.category || ' (posted 22 Dec 2026, was missing)', 'expense', r.id,
      jsonb_build_array(
        jsonb_build_object('account_code', '5100', 'debit', r.amount),
        jsonb_build_object('account_code', '1000', 'credit', r.amount)
      ),
      'expense:' || r.id::text
    );
    update journal_entries set entry_date = r.expense_date where id = v_entry;
    n := n + 1;
  end loop;

  update accounting_failures f set resolved = true
  where f.reference_type = 'expense' and not f.resolved
    and exists (select 1 from journal_entries j where j.dedupe_key = 'expense:' || f.reference_id::text);

  raise notice 'Posted % missing expense entries', n;
end
$repair$;

commit;

-- Check per shop: expenses, how many have an accounting entry (must be equal),
-- and whether the books' Expenses account matches the expenses list.
select o.name as shop,
       count(e.id) as expenses,
       count(j.id) as with_accounting_entry,
       coalesce(sum(e.amount), 0) as expenses_total,
       (select coalesce(sum(l.debit - l.credit), 0)
          from journal_entry_lines l
          join journal_entries je on je.id = l.journal_entry_id
          join chart_of_accounts a on a.id = l.account_id
         where je.organization_id = o.id and a.code = '5100' and je.reference_type = 'expense') as in_books
from organizations o
join expenses e on e.organization_id = o.id
left join journal_entries j on j.organization_id = o.id and j.dedupe_key = 'expense:' || e.id::text
group by o.id, o.name
order by o.name;
