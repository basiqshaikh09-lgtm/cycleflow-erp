-- =====================================================================
-- CycleFlow: day-end cash count (28 Dec 2026). Run after 2026-12-27-counter-screen.sql. Safe to run again.
--
-- At closing, staff count the cash in the drawer. CycleFlow compares it with what should be there:
--   last count + cash in - cash out since then (from the books) + repair cash.
--   * The amount that should be there is worked out HERE and is given only AFTER the count is saved.
--     The table itself can be read only by owner, admin, manager and accountant.
--   * Counting again keeps the first count, so the owner sees both.
--   * A shortage never changes the books. It is only shown.
--   * "Cash moved": to the bank, from the bank, taken or added by the owner -> these ARE entered in the
--     books (Cash, Bank, Owner's Equity), so the Cash Book and Bank Reconciliation are right too.
--     Repair cash is only counted for the drawer: repairs are not in the books yet.
--   * An expense entered later for a day that was already counted does not disturb today's count.
-- Nothing about GST is touched. One drawer per shop.
-- =====================================================================
begin;

create table if not exists public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  count_day date not null,
  counted_at timestamptz not null default now(),
  created_by uuid,
  counted_name text,
  notes jsonb not null default '{}'::jsonb,       -- {"500": 12, "100": 4}
  coins numeric(12, 2) not null default 0,         -- coins and anything not in the list
  counted numeric(14, 2) not null check (counted >= 0),
  opening numeric(14, 2),                          -- null = the first count (starting point)
  expected numeric(14, 2),
  difference numeric(14, 2),                       -- minus = short, plus = extra
  parts jsonb not null default '{}'::jsonb,        -- where the cash came from and went
  late numeric(14, 2) not null default 0,          -- entered later for days already counted (left out)
  book_balance numeric not null default 0,         -- Cash in the books at that moment
  start_count_id uuid references public.cash_counts(id) on delete set null,
  replaced_by uuid references public.cash_counts(id) on delete set null,
  reason text,
  idempotency_key text
);
create index if not exists cash_counts_org_at on public.cash_counts (organization_id, counted_at desc);
create unique index if not exists cash_counts_key on public.cash_counts (organization_id, idempotency_key) where idempotency_key is not null;

create table if not exists public.cash_moves (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('to_bank', 'from_bank', 'owner_took', 'owner_added', 'repair')),
  amount numeric(14, 2) not null check (amount > 0),
  note text,
  created_by uuid,
  created_name text,
  created_at timestamptz not null default now(),
  count_id uuid references public.cash_counts(id) on delete set null, -- the count that included it
  cancelled_at timestamptz,
  cancelled_by uuid,
  idempotency_key text
);
create index if not exists cash_moves_org_at on public.cash_moves (organization_id, created_at desc);
create index if not exists cash_moves_count on public.cash_moves (count_id);
create unique index if not exists cash_moves_key on public.cash_moves (organization_id, idempotency_key) where idempotency_key is not null;

alter table public.cash_counts enable row level security;
alter table public.cash_moves enable row level security;
revoke all on public.cash_counts, public.cash_moves from public, anon, authenticated;
grant select on public.cash_counts, public.cash_moves to authenticated;
drop policy if exists "office can view cash counts" on public.cash_counts;
create policy "office can view cash counts" on public.cash_counts for select to authenticated using (organization_id in (select public._office_org_ids()));
drop policy if exists "office can view cash moves" on public.cash_moves;
create policy "office can view cash moves" on public.cash_moves for select to authenticated using (organization_id in (select public._office_org_ids()));

-- ---------------------------------------------------------------- helpers
-- everyone except the mechanic
create or replace function public._can_count_cash(p_org uuid)
returns boolean language sql stable security definer set search_path to 'public'
as $function$ select exists (select 1 from org_members where organization_id = p_org and user_id = auth.uid() and role in ('owner', 'admin', 'manager', 'accountant', 'staff')); $function$;

create or replace function public._member_name(p_org uuid)
returns text language sql stable security definer set search_path to 'public'
as $function$ select coalesce(nullif(btrim(full_name), ''), email) from org_members where organization_id = p_org and user_id = auth.uid() limit 1; $function$;

-- the last count that still stands
create or replace function public._last_cash_count(p_org uuid)
returns uuid language sql stable security definer set search_path to 'public'
as $function$ select id from cash_counts where organization_id = p_org and replaced_by is null order by counted_at desc, id desc limit 1; $function$;

-- what happened to the cash since a count. p_replaces: a count being done again (its repair cash counts once more)
create or replace function public._cash_since(p_org uuid, p_start uuid, p_replaces uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare s cash_counts%rowtype; v_tz text := public._org_tz(p_org); v_now numeric; v_late numeric; v_open numeric; v_parts jsonb; v_known numeric; v_repair numeric; v_moved numeric;
begin
  select * into s from cash_counts where id = p_start and organization_id = p_org;

  -- one statement, so every figure is from the same moment
  with line as (
    select l.debit - l.credit as amt, e.reference_type as typ, e.reference_id as ref,
           s.id is not null and e.created_at > s.counted_at as is_new,
           (e.created_at at time zone v_tz)::date > e.entry_date and e.entry_date <= s.count_day as is_late
    from journal_entry_lines l
    join journal_entries e on e.id = l.journal_entry_id
    join chart_of_accounts a on a.id = l.account_id
    where e.organization_id = p_org and a.organization_id = p_org and a.code = '1000'
  ), grp as (
    select case
        when line.typ = 'sales_invoice' then 'sales'
        when line.typ = 'sales_payment' then 'dues'
        when line.typ in ('expense', 'expense_cancel') then 'expenses'
        when line.typ in ('purchase_invoice', 'purchase_payment') then 'suppliers'
        when line.typ = 'credit_note' then 'refunds'
        when line.typ = 'debit_note' then 'supplier_refunds'
        when line.typ = 'cash_move' then coalesce(m.kind, 'other')
        else 'other' end as part, sum(line.amt) as amt
    from line left join cash_moves m on line.typ = 'cash_move' and m.id = line.ref
    where line.is_new and not coalesce(line.is_late, false) and line.typ is distinct from 'opening_balance'
    group by 1
  )
  select (select coalesce(sum(amt), 0) from line),
         (select coalesce(sum(amt), 0) from line where is_new and is_late and typ is distinct from 'opening_balance'),
         (select coalesce(sum(amt), 0) from line where is_new and typ = 'opening_balance'),
         (select coalesce(jsonb_object_agg(part, round(amt, 2)), '{}'::jsonb) from grp where round(amt, 2) <> 0),
         (select coalesce(sum(round(amt, 2)), 0) from grp)
  into v_now, v_late, v_open, v_parts, v_known;

  if s.id is null then
    return jsonb_build_object('book_balance', v_now, 'opening', null, 'expected', null, 'late', 0, 'parts', '{}'::jsonb);
  end if;

  select coalesce(sum(amount), 0) into v_repair from cash_moves
  where organization_id = p_org and kind = 'repair' and cancelled_at is null and (count_id is null or count_id = p_replaces);
  if v_repair <> 0 then v_parts := v_parts || jsonb_build_object('repair', v_repair); end if;

  -- taken from the balances, so an entry saved in the same second as the last count is never lost
  v_moved := round(v_now - s.book_balance - v_late - v_open, 2);
  if v_moved <> v_known then
    v_parts := v_parts || jsonb_build_object('other', coalesce((v_parts->>'other')::numeric, 0) + v_moved - v_known);
  end if;
  return jsonb_build_object('book_balance', v_now, 'opening', s.counted, 'expected', s.counted + v_moved + v_repair, 'late', round(v_late, 2), 'parts', v_parts);
end;
$function$;

-- ---------------------------------------------------------------- cash moved
create or replace function public.record_cash_move(p_organization_id uuid, p_kind text, p_amount numeric, p_note text default null, p_idempotency_key text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_id uuid; v_amount numeric := round(coalesce(p_amount, 0), 2); v_note text := nullif(left(btrim(coalesce(p_note, '')), 200), ''); v_title text; v_dr text; v_cr text;
begin
  if not public._can_count_cash(p_organization_id) then raise exception 'not_authorized: you cannot record cash here'; end if;
  perform pg_advisory_xact_lock(hashtext('cash_drawer' || p_organization_id::text));
  if p_idempotency_key is not null then
    select id into v_id from cash_moves where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_id is not null then return v_id; end if;
  end if;
  if v_amount <= 0 or v_amount > 100000000 then raise exception 'invalid_amount: enter an amount above zero'; end if;
  case p_kind
    when 'to_bank' then v_title := 'Cash put in the bank'; v_dr := '1010'; v_cr := '1000';
    when 'from_bank' then v_title := 'Cash taken from the bank'; v_dr := '1000'; v_cr := '1010';
    when 'owner_took' then v_title := 'Cash taken by the owner'; v_dr := '3000'; v_cr := '1000';
    when 'owner_added' then v_title := 'Cash added by the owner'; v_dr := '1000'; v_cr := '3000';
    when 'repair' then v_title := 'Repair cash'; -- repairs are not in the books yet, so only the drawer knows
    else raise exception 'invalid_request: choose what happened to the cash';
  end case;

  insert into cash_moves (organization_id, kind, amount, note, created_by, created_name, idempotency_key)
  values (p_organization_id, p_kind, v_amount, v_note, auth.uid(), public._member_name(p_organization_id), p_idempotency_key) returning id into v_id;
  if v_dr is not null then
    perform public._post_journal(p_organization_id, v_title || coalesce(': ' || v_note, ''), 'cash_move', v_id,
      jsonb_build_array(jsonb_build_object('account_code', v_dr, 'debit', v_amount), jsonb_build_object('account_code', v_cr, 'credit', v_amount)), 'cashmove:' || v_id::text);
  end if;
  perform public._log(p_organization_id, 'added', 'cash moved', v_title, jsonb_build_array(jsonb_build_object('field', 'amount', 'from', null, 'to', v_amount)), v_note);
  return v_id;
end;
$function$;

-- a mistake can be taken back until the next count (by the person who entered it, or the office)
create or replace function public.cancel_cash_move(p_move_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v cash_moves%rowtype; v_entry uuid; v_new uuid; v_lines jsonb;
begin
  select * into v from cash_moves where id = p_move_id;
  if v.id is null or not public._can_count_cash(v.organization_id) then raise exception 'not_found: entry not found'; end if;
  perform pg_advisory_xact_lock(hashtext('cash_drawer' || v.organization_id::text));
  select * into v from cash_moves where id = p_move_id for update;
  if v.created_by is distinct from auth.uid() and not public._is_financial_member(v.organization_id) then
    raise exception 'not_authorized: only the person who entered it, or the office, can cancel it';
  end if;
  if v.cancelled_at is not null then return; end if;
  if v.count_id is not null then raise exception 'cash_already_counted: this is part of a finished count'; end if;

  select id into v_entry from journal_entries where organization_id = v.organization_id and dedupe_key = 'cashmove:' || v.id::text;
  if v_entry is not null then
    if exists (select 1 from journal_entry_lines where journal_entry_id = v_entry and reconciled) then
      raise exception 'bank_ticked: untick this in Bank Reconciliation first';
    end if;
    select jsonb_agg(jsonb_build_object('account_code', a.code, 'debit', l.credit, 'credit', l.debit)) into v_lines
    from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id where l.journal_entry_id = v_entry;
    v_new := public._post_journal(v.organization_id, 'Cancelled: cash moved', 'cash_move', v.id, v_lines, 'cashmovecancel:' || v.id::text);
    -- the two bank lines cancel out, so they don't wait in Bank Reconciliation
    update journal_entry_lines l set reconciled = true from chart_of_accounts a
    where a.id = l.account_id and a.code = '1010' and l.journal_entry_id in (v_entry, v_new);
  end if;
  update cash_moves set cancelled_at = now(), cancelled_by = auth.uid() where id = v.id;
  perform public._log(v.organization_id, 'cancelled', 'cash moved', null, jsonb_build_array(jsonb_build_object('field', 'amount', 'from', v.amount, 'to', null)));
end;
$function$;

-- ---------------------------------------------------------------- the count
-- for the closing screen: never says how much should be in the drawer
create or replace function public.get_cash_day(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare v_last cash_counts%rowtype;
begin
  if not public._can_count_cash(p_organization_id) then raise exception 'not_authorized: you cannot count cash here'; end if;
  select * into v_last from cash_counts where id = public._last_cash_count(p_organization_id);
  return jsonb_build_object(
    'last', case when v_last.id is null then null else jsonb_build_object('counted_at', v_last.counted_at, 'counted_name', v_last.counted_name) end,
    'moves', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'amount', m.amount, 'note', m.note, 'at', m.created_at, 'name', m.created_name,
        'can_cancel', m.created_by = auth.uid() or public._is_financial_member(p_organization_id)) order by m.created_at)
      from cash_moves m where m.organization_id = p_organization_id and m.count_id is null and m.cancelled_at is null), '[]'::jsonb));
end;
$function$;

create or replace function public.save_cash_count(p_organization_id uuid, p_notes jsonb, p_coins numeric default 0, p_replaces uuid default null, p_idempotency_key text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_last cash_counts%rowtype; v_id uuid; v_counted numeric; v_start uuid; x jsonb; k text; n text; v_expected numeric; r cash_counts%rowtype; v_notes jsonb := '{}'::jsonb;
begin
  if not public._can_count_cash(p_organization_id) then raise exception 'not_authorized: you cannot count cash here'; end if;
  perform pg_advisory_xact_lock(hashtext('cash_drawer' || p_organization_id::text));

  if p_idempotency_key is not null then
    select id into v_id from cash_counts where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
  end if;
  if v_id is null then
    v_counted := round(coalesce(p_coins, 0), 2);
    if v_counted < 0 or v_counted > 100000000 then raise exception 'invalid_amount: check the coins amount'; end if;
    if p_notes is not null and jsonb_typeof(p_notes) <> 'object' then raise exception 'invalid_request: the notes are not readable'; end if;
    for k, n in select * from jsonb_each_text(coalesce(p_notes, '{}'::jsonb)) loop
      if k not in ('500', '200', '100', '50', '20', '10') or n is null or n !~ '^[0-9]{1,6}$' then raise exception 'invalid_amount: check the number of notes'; end if;
      if n::int > 0 then
        v_counted := v_counted + k::int * n::int;
        v_notes := v_notes || jsonb_build_object(k, n::int);
      end if;
    end loop;

    select * into v_last from cash_counts where id = public._last_cash_count(p_organization_id);
    if p_replaces is not null then
      if v_last.id is distinct from p_replaces or v_last.counted_at < now() - interval '12 hours' then
        raise exception 'count_too_old: this count can no longer be done again';
      end if;
      v_start := v_last.start_count_id;
    else
      v_start := v_last.id;
    end if;

    x := public._cash_since(p_organization_id, v_start, p_replaces);
    v_expected := (x->>'expected')::numeric;
    insert into cash_counts (organization_id, count_day, counted_at, created_by, counted_name, notes, coins, counted, opening, expected, difference, parts, late, book_balance, start_count_id, idempotency_key)
    values (p_organization_id, (now() at time zone public._org_tz(p_organization_id))::date, clock_timestamp(), auth.uid(), public._member_name(p_organization_id), v_notes, round(coalesce(p_coins, 0), 2), v_counted,
      (x->>'opening')::numeric, v_expected, v_counted - v_expected, x->'parts', (x->>'late')::numeric, (x->>'book_balance')::numeric, v_start, p_idempotency_key)
    returning id into v_id;
    if p_replaces is not null then update cash_counts set replaced_by = v_id where id = p_replaces; end if;
    update cash_moves set count_id = v_id where organization_id = p_organization_id and (count_id is null or count_id = p_replaces);

    perform public._log(p_organization_id, case when p_replaces is null then 'counted' else 'counted again' end, 'cash', null,
      jsonb_build_array(jsonb_build_object('field', 'counted', 'from', null, 'to', v_counted))
      || case when v_expected is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('field', 'expected', 'from', null, 'to', v_expected), jsonb_build_object('field', 'difference', 'from', null, 'to', v_counted - v_expected)) end);
  end if;

  select * into r from cash_counts where id = v_id;
  return jsonb_build_object('id', r.id, 'counted', r.counted, 'opening', r.opening, 'expected', r.expected, 'difference', r.difference, 'parts', r.parts, 'late', r.late, 'reason', r.reason);
end;
$function$;

create or replace function public.set_cash_count_reason(p_count_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v cash_counts%rowtype; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
begin
  select * into v from cash_counts where id = p_count_id for update;
  if v.id is null or not public._can_count_cash(v.organization_id) then raise exception 'not_found: count not found'; end if;
  if not public._is_financial_member(v.organization_id) and (v.created_by is distinct from auth.uid() or v.counted_at < now() - interval '12 hours') then
    raise exception 'not_authorized: only the person who counted, on the same day, or the office can write the reason';
  end if;
  if v_reason is null then raise exception 'reason_needed: write a reason'; end if;
  if v_reason is not distinct from v.reason then return; end if;
  update cash_counts set reason = v_reason where id = v.id;
  perform public._log(v.organization_id, 'explained', 'cash count', to_char(v.count_day, 'DD Mon YYYY'), jsonb_build_array(jsonb_build_object('field', 'difference', 'from', null, 'to', v.difference)), v_reason);
end;
$function$;

-- ---------------------------------------------------------------- backup and restore know the new tables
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
    'cash_counts', 'cash_moves'];
$function$;

create or replace function public._restore_check(p_org uuid)
returns void
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from org_members where organization_id = p_org and user_id = auth.uid() and role = 'owner') then
    raise exception 'not_authorized: only the owner can restore a backup';
  end if;
  if exists (select 1 from products where organization_id = p_org) or exists (select 1 from customers where organization_id = p_org)
     or exists (select 1 from suppliers where organization_id = p_org) or exists (select 1 from sales_invoices where organization_id = p_org)
     or exists (select 1 from purchase_invoices where organization_id = p_org) or exists (select 1 from purchase_orders where organization_id = p_org)
     or exists (select 1 from repair_tickets where organization_id = p_org) or exists (select 1 from expenses where organization_id = p_org)
     or exists (select 1 from employees where organization_id = p_org) or exists (select 1 from journal_entries where organization_id = p_org)
     or exists (select 1 from leads where organization_id = p_org) or exists (select 1 from coupons where organization_id = p_org)
     or exists (select 1 from cash_counts where organization_id = p_org) or exists (select 1 from cash_moves where organization_id = p_org) then
    raise exception 'restore_not_empty: this shop already has records';
  end if;
end;
$function$;

revoke execute on function public._can_count_cash(uuid), public._member_name(uuid), public._last_cash_count(uuid), public._cash_since(uuid, uuid, uuid),
  public._restore_tables(), public._restore_check(uuid) from public, anon, authenticated;
revoke execute on function public.record_cash_move(uuid, text, numeric, text, text), public.cancel_cash_move(uuid), public.get_cash_day(uuid),
  public.save_cash_count(uuid, jsonb, numeric, uuid, text), public.set_cash_count_reason(uuid, text) from public, anon;
grant execute on function public.record_cash_move(uuid, text, numeric, text, text), public.cancel_cash_move(uuid), public.get_cash_day(uuid),
  public.save_cash_count(uuid, jsonb, numeric, uuid, text), public.set_cash_count_reason(uuid, text) to authenticated;

commit;

-- Check: tables_ready = 2, functions_ready = 5
select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('cash_counts', 'cash_moves') and c.relrowsecurity) as tables_ready,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
          and p.proname in ('record_cash_move', 'cancel_cash_move', 'get_cash_day', 'save_cash_count', 'set_cash_count_reason')) as functions_ready;
