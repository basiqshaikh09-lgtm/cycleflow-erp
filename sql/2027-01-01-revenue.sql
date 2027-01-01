-- Revenue with GST, by day, week, month or financial year.
-- Used by the dashboard card (this week) and by Reports, Revenue.
-- 1 Jan, second version: a balance written off "as discount" is taken off too.
-- Only reads. Changes no bill, no GST amount and no account. Safe to run again.

create or replace function public.get_revenue(
  p_organization_id uuid, p_by text default 'week', p_from date default null, p_to date default null
) returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_tz text; v_from timestamptz; v_to timestamptz; r jsonb;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()
                 and role in ('owner', 'admin', 'manager', 'accountant')) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the revenue';
  end if;
  if p_by is null or p_by not in ('day', 'week', 'month', 'year') then
    raise exception 'invalid_request: choose day, week, month or year';
  end if;

  v_tz := public._org_tz(p_organization_id);
  v_from := p_from::timestamp at time zone v_tz;
  v_to := (p_to + 1)::timestamp at time zone v_tz;

  -- total = what the bill says, with GST, after the discount given in billing. Returns count on the day they
  -- came back, and a balance written off as discount on the day it was written off (as in Profit & Loss).
  -- kept = the bills of that day less whatever was written off on them later; used for Today's Sales.
  with moves as (
    select created_at at time zone v_tz as at, 1 as bills, total as sales, 0::numeric as returns,
           -- a very old write-off with no accounting entry of its own counts on the day of the bill
           case when written_off > 0 and not exists (
                  select 1 from journal_entries w where w.organization_id = p_organization_id
                    and w.reference_type = 'sales_invoice_writeoff' and w.reference_id = sales_invoices.id)
                then written_off else 0 end as let_off,
           total - written_off as kept
    from sales_invoices
    where organization_id = p_organization_id and type = 'invoice'
      and (v_from is null or created_at >= v_from) and (v_to is null or created_at < v_to)
    union all
    select created_at at time zone v_tz, 0, 0, total, 0, 0
    from credit_notes
    where organization_id = p_organization_id
      and (v_from is null or created_at >= v_from) and (v_to is null or created_at < v_to)
    union all
    select w.entry_date::timestamp, 0, 0, 0, l.credit - l.debit, 0
    from journal_entries w
    join journal_entry_lines l on l.journal_entry_id = w.id
    join chart_of_accounts a on a.id = l.account_id and a.code = '1100'
    where w.organization_id = p_organization_id and w.reference_type = 'sales_invoice_writeoff'
      and (p_from is null or w.entry_date >= p_from) and (p_to is null or w.entry_date <= p_to)
  ), periods as (
    select (case when p_by = 'year' then date_trunc('year', at - interval '3 months') + interval '3 months' -- April to March
                 else date_trunc(p_by, at) end)::date as start, -- weeks start on Monday
           bills, sales, returns, let_off, kept
    from moves
  ), sums as (
    select start, sum(bills)::int as bills, sum(sales) as sales, sum(returns) as returns,
           sum(let_off) as let_off, sum(kept) as kept from periods group by start
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'start', start, 'bills', bills, 'sales', sales, 'returns', returns, 'let_off', let_off,
      'revenue', sales - returns - let_off, 'kept', kept
    ) order by start desc), '[]'::jsonb)
  into r from sums;
  return r;
end;
$function$;

revoke all on function public.get_revenue(uuid, text, date, date) from public, anon;
grant execute on function public.get_revenue(uuid, text, date, date) to authenticated;

notify pgrst, 'reload schema';

-- should show 1 and 1
select count(*) as function_ready, count(*) filter (where p.prosrc like '%let_off%') as discounts_ready
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'get_revenue';
