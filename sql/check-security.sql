-- =====================================================================
-- CycleFlow: security check of the live database. READ ONLY: it changes nothing.
-- Every line should say OK. Lines that say LOOK need a look; INFO lines are details.
-- It shows no customer data and no keys, so the result is safe to paste in the chat.
-- =====================================================================
with sec as (
  select p.oid, p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef),
checks as (
  select 1 as no, 'Row-level security on every table' as item,
    coalesce(string_agg(c.relname, ', '), '') as problem from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  union all
  select 2, 'Views respect row-level security', coalesce(string_agg(c.relname, ', '), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and (c.relkind = 'm' or (c.relkind = 'v' and not coalesce(c.reloptions::text ~* 'security_invoker=(true|on|1)', false)))
  union all
  select 3, 'Functions with extra rights have a fixed search path', coalesce(string_agg(s.proname, ', '), '') from sec s
    where not exists (select 1 from unnest(coalesce(s.proconfig, '{}')) x where x like 'search_path=%')
  union all
  select 4, 'Internal functions cannot be called from the app', coalesce(string_agg(s.proname, ', '), '') from sec s
    where s.proname like '\_%' and has_function_privilege('authenticated', s.oid, 'execute')
      and s.proname not in ('_is_people_manager', '_office_org_ids', '_manager_org_ids', '_admin_org_ids', '_seller_org_ids', '_can_manage_logo')
  union all
  select 5, 'Files are private (except shop logos)', coalesce(string_agg(b.id, ', '), '') from storage.buckets b where b.public and b.id <> 'shop-logos'
  union all
  select 6, 'File uploads have a size and type limit', coalesce(string_agg(b.id, ', '), '') from storage.buckets b
    where b.id <> 'backups' and (b.file_size_limit is null or b.allowed_mime_types is null)
  union all
  select 7, 'All CycleFlow SQL files have been run', coalesce(string_agg(w.f, ', '), '') from (values
      ('create_debit_note', 'purchase-returns'), ('get_account_balances', 'report-totals'), ('_balance_guard', 'close-direct-writes'),
      ('create_expense', 'expenses-one-step'), ('_can_manage_logo', 'shop-logos'), ('_money_account', 'cash-and-bank'),
      ('record_employee_payment', 'salaries-attendance'), ('_office_org_ids', 'employee-limits'), ('cancel_employee_payment', 'cancel-employee-payment'),
      ('set_repair_discount', 'repair-discount'), ('save_opening_balances', 'opening-balances'), ('get_low_stock', 'safety-and-stock-loss'),
      ('finish_restore', 'restore-backup'), ('set_month_lock', 'history-and-month-lock'), ('_upi_guard', 'upi-qr'), ('read_counter_screen', 'counter-screen'), ('save_cash_count', 'cash-count'), ('upload_offline_bill', 'offline-bills'), ('edit_sale', 'edit-bill'), ('get_revenue', 'revenue'), ('transfer_stock', 'stock-transfer')) w(fn, f)
    where not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = w.fn)
  union all
  select 8, 'Books balance in every shop', coalesce(string_agg(x.org::text, ', '), '') from (
    select e.organization_id as org from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id
    group by 1 having abs(sum(l.debit) - sum(l.credit)) > 0.01) x)
select no, item, case when problem = '' then 'OK' else 'LOOK' end as result, problem as details from checks
union all
select 20, 'File bucket: ' || b.id, 'INFO', case when b.public then 'public' else 'private' end || ', limit ' || coalesce(pg_size_pretty(b.file_size_limit), 'none')
  || ', types ' || coalesce(array_to_string(b.allowed_mime_types, ' '), 'any') from storage.buckets b
union all
select 21, 'File rule: ' || p.policyname, 'INFO', p.cmd || ' for ' || array_to_string(p.roles, ',') || ': ' || left(regexp_replace(coalesce(p.qual, '') || ' ' || coalesce(p.with_check, ''), '\s+', ' ', 'g'), 300)
  from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
union all
select 22, 'Platform admins (should be only you)', 'INFO', count(*)::text from platform_admins
order by 1, 2;
