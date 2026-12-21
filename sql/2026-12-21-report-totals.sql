-- =====================================================================
-- CycleFlow: accounting reports that are always complete
-- (21 Dec 2026)
--
-- The database hands the app at most 1000 rows per request. Trial Balance,
-- Balance Sheet, Cash Book and Bank Reconciliation used to read every
-- accounting line one by one, so after 1000 lines their totals were silently
-- wrong. These functions add everything up inside the database and send back
-- one finished answer, so there is no limit (and much less work for the server).
--
-- Only owners, admins, managers and accountants can use them.
-- Read-only: nothing is changed. Safe to run more than once.
-- =====================================================================

begin;

-- small helper: is the person signed in a financial role in this shop?
create or replace function public._is_financial_member(p_organization_id uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  );
$function$;

revoke execute on function public._is_financial_member(uuid) from public, anon, authenticated;

-- 1. Every account with its total debit and credit (up to a date, or all time)
create or replace function public.get_account_balances(p_organization_id uuid, p_to date default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
begin
  if not public._is_financial_member(p_organization_id) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the books';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'code', a.code, 'name', a.name, 'type', a.type,
             'debit', coalesce(t.debit, 0), 'credit', coalesce(t.credit, 0))
           order by a.code)
    from chart_of_accounts a
    left join (
      select l.account_id, sum(l.debit) as debit, sum(l.credit) as credit
      from journal_entry_lines l
      join journal_entries e on e.id = l.journal_entry_id
      where e.organization_id = p_organization_id
        and (p_to is null or e.entry_date <= p_to)
      group by l.account_id
    ) t on t.account_id = a.id
    where a.organization_id = p_organization_id
  ), '[]'::jsonb);
end;
$function$;

grant execute on function public.get_account_balances(uuid, date) to authenticated;

-- 2. Cash Book for a period: the opening balance plus every cash line in the period
create or replace function public.get_cash_book(p_organization_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare v_cash uuid; v_opening numeric; v_rows jsonb;
begin
  if not public._is_financial_member(p_organization_id) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the books';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_request: choose a period of up to about a year';
  end if;

  select id into v_cash from chart_of_accounts where organization_id = p_organization_id and code = '1000';
  if v_cash is null then
    return jsonb_build_object('opening', 0, 'rows', '[]'::jsonb);
  end if;

  select coalesce(sum(l.debit - l.credit), 0) into v_opening
  from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id
  where l.account_id = v_cash and e.organization_id = p_organization_id and e.entry_date < p_from;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'date', x.entry_date, 'description', x.description,
           'debit', x.debit, 'credit', x.credit) order by x.entry_date, x.created_at, x.id), '[]'::jsonb)
  into v_rows
  from (
    select l.id, e.entry_date, e.created_at, e.description, l.debit, l.credit
    from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id
    where l.account_id = v_cash and e.organization_id = p_organization_id
      and e.entry_date between p_from and p_to
  ) x;

  return jsonb_build_object('opening', v_opening, 'rows', v_rows);
end;
$function$;

grant execute on function public.get_cash_book(uuid, date, date) to authenticated;

-- 3. Bank reconciliation: every line not yet ticked, plus the latest ticked ones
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

  select id into v_cash from chart_of_accounts where organization_id = p_organization_id and code = '1000';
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

grant execute on function public.get_bank_reconciliation(uuid) to authenticated;

commit;

-- Check: shows the three new report functions
select proname as new_function from pg_proc
where proname in ('get_account_balances', 'get_cash_book', 'get_bank_reconciliation')
order by 1;
