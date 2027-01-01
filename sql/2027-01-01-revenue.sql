-- Revenue with GST, by day, week, month or financial year.
-- Used by the dashboard card (this week) and by Reports, Revenue.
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

  -- total = what the bill says, with GST. Returns count on the day they came back.
  with moves as (
    select created_at at time zone v_tz as at, 1 as bills, total as sales, 0::numeric as returns
    from sales_invoices
    where organization_id = p_organization_id and type = 'invoice'
      and (v_from is null or created_at >= v_from) and (v_to is null or created_at < v_to)
    union all
    select created_at at time zone v_tz, 0, 0, total
    from credit_notes
    where organization_id = p_organization_id
      and (v_from is null or created_at >= v_from) and (v_to is null or created_at < v_to)
  ), periods as (
    select (case when p_by = 'year' then date_trunc('year', at - interval '3 months') + interval '3 months' -- April to March
                 else date_trunc(p_by, at) end)::date as start, -- weeks start on Monday
           bills, sales, returns
    from moves
  ), sums as (
    select start, sum(bills)::int as bills, sum(sales) as sales, sum(returns) as returns from periods group by start
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'start', start, 'bills', bills, 'sales', sales, 'returns', returns, 'revenue', sales - returns
    ) order by start desc), '[]'::jsonb)
  into r from sums;
  return r;
end;
$function$;

revoke all on function public.get_revenue(uuid, text, date, date) from public, anon;
grant execute on function public.get_revenue(uuid, text, date, date) to authenticated;

notify pgrst, 'reload schema';

-- should show 1
select count(*) as function_ready from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'get_revenue';
