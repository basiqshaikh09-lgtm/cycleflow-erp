-- =====================================================================
-- CycleFlow: bills made without internet (30 Dec 2026). Run after 2026-12-29-speed.sql. Safe to run again.
--
-- While the internet is off, the billing computer keeps the bill and prints a slip with a temporary number.
-- When it is back, the computer sends each bill here:
--   * The same bill sent twice is saved once (also when the internet was cut in the middle of a sale).
--   * It is saved by the normal sale function, so stock, dues, GST and the books work exactly as always.
--   * A new customer's phone number is looked up first, so the same person is not saved twice.
--   * The bill keeps the day and time of the sale (unless that month is already locked: then today).
--   * If it can't be saved (for example sold out meanwhile), it is kept in offline_bills as "attention".
--     Nothing is lost, and nothing is half saved. Sellers can try again; only the owner or an admin can drop it.
-- No GST rate or calculation changes.
-- =====================================================================
begin;

create table if not exists public.offline_bills (
  id uuid primary key,                       -- made on the billing computer; also the sale's idempotency key
  organization_id uuid not null references public.organizations(id) on delete cascade,
  slip_no text not null,
  made_at timestamptz not null,
  made_by_name text,
  customer_name text,
  total numeric(14, 2) not null default 0,
  bill jsonb not null,
  status text not null check (status in ('posted', 'attention', 'dropped')),
  invoice_id uuid references public.sales_invoices(id) on delete set null,
  problem text,
  uploaded_by uuid,
  uploaded_at timestamptz not null default now(),
  drop_reason text,
  dropped_by uuid
);
create index if not exists offline_bills_org_at on public.offline_bills (organization_id, made_at desc);
create index if not exists offline_bills_attention on public.offline_bills (organization_id) where status = 'attention';
create index if not exists offline_bills_invoice on public.offline_bills (invoice_id);
alter table public.offline_bills enable row level security;
revoke all on public.offline_bills from public, anon, authenticated;
grant select on public.offline_bills to authenticated;
drop policy if exists "sellers and office can view offline bills" on public.offline_bills;
create policy "sellers and office can view offline bills" on public.offline_bills for select to authenticated
  using (organization_id in (select public._seller_org_ids()) or organization_id in (select public._office_org_ids()));

-- saves one waiting bill as a real sale: all of it, or nothing
create or replace function public._post_offline_bill(p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  o offline_bills%rowtype; b jsonb; v_customer uuid; v_name text; v_phone text; v_inv uuid; v_new boolean := false; v_total numeric; v_split numeric;
  v_made timestamptz; v_day date; v_lock date; v_problem text;
begin
  select * into o from offline_bills where id = p_id for update;
  b := o.bill;
  begin
    -- the customer
    v_customer := nullif(b->>'customer_id', '')::uuid;
    if v_customer is not null and not exists (select 1 from customers where id = v_customer and organization_id = o.organization_id) then v_customer := null; end if;
    if v_customer is null then
      v_name := nullif(left(btrim(coalesce(b#>>'{new_customer,name}', b->>'customer_name', '')), 200), '');
      v_phone := right(regexp_replace(coalesce(b#>>'{new_customer,phone}', ''), '\D', '', 'g'), 10);
      if length(v_phone) = 10 then
        perform pg_advisory_xact_lock(hashtext('offline_customer' || o.organization_id::text)); -- two computers, the same new person
        select id into v_customer from customers
        where organization_id = o.organization_id and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_phone
        order by (lower(btrim(name)) = lower(coalesce(v_name, ''))) desc, created_at, id limit 1;
      end if;
      if v_customer is null and v_name is not null then
        insert into customers (organization_id, name, phone) values (o.organization_id, v_name, nullif(v_phone, '')) returning id into v_customer;
      end if;
    end if;

    -- the sale (the normal function). If the internet was cut in the middle, it may already be there.
    select id into v_inv from sales_invoices where organization_id = o.organization_id and idempotency_key = o.id::text;
    if v_inv is null then
      v_inv := public.complete_sale(o.organization_id, v_customer, b->'items', coalesce((b->>'discount')::numeric, 0), coalesce(b->>'payment_method', 'cash'),
        coalesce((b->>'amount_paid')::numeric, 0), o.id::text, null);
      v_new := true;
    end if;
    select total into v_total from sales_invoices where id = v_inv;
    if v_new and abs(v_total - o.total) > 0.01 then raise exception 'offline_total: the slip says %, the bill comes to %', o.total, v_total; end if;
    if v_new and v_customer is null and exists (select 1 from sales_invoices where id = v_inv and amount_due > coalesce((b#>>'{split,amount}')::numeric, 0)) then
      raise exception 'offline_no_customer: a bill that is not fully paid needs a customer';
    end if;

    -- the second part of a split payment
    v_split := coalesce((b#>>'{split,amount}')::numeric, 0);
    if v_split > 0 and not exists (select 1 from sales_payments where invoice_id = v_inv) then
      perform public.record_sale_payment(v_inv, v_split, coalesce(b#>>'{split,method}', 'cash'));
    end if;

    -- the day and time of the sale
    if v_new then
      v_made := case when o.made_at > now() or o.made_at < now() - interval '60 days' then now() else o.made_at end; -- the computer's clock was wrong
      v_day := (v_made at time zone public._org_tz(o.organization_id))::date;
      select locked_through into v_lock from period_locks where organization_id = o.organization_id;
      if v_lock is null or v_day > v_lock then
        update sales_invoices set created_at = v_made where id = v_inv;
        update sales_payments set created_at = v_made where invoice_id = v_inv;
        update journal_entries set entry_date = v_day where organization_id = o.organization_id and entry_date <> v_day
          and (dedupe_key = 'sale:' || v_inv::text or dedupe_key in (select 'salepay:' || p.id::text from sales_payments p where p.invoice_id = v_inv));
      end if;
    end if;
    update offline_bills set status = 'posted', invoice_id = v_inv, problem = null where id = o.id;
  exception when others then
    v_problem := left(sqlerrm, 300); -- everything above is undone
    update offline_bills set status = 'attention', invoice_id = null, problem = v_problem where id = o.id;
  end;
end;
$function$;

create or replace function public._offline_bill_answer(p_id uuid)
returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object('status', o.status, 'invoice_id', o.invoice_id, 'invoice_number', s.invoice_number, 'problem', o.problem)
  from offline_bills o left join sales_invoices s on s.id = o.invoice_id where o.id = p_id;
$function$;

create or replace function public.upload_offline_bill(p_organization_id uuid, p_bill jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_id uuid; v_org uuid; v_total numeric; v_made timestamptz;
begin
  if not public._can_sell(p_organization_id) then raise exception 'not_authorized: you cannot make bills in this shop'; end if;
  if p_bill is null or jsonb_typeof(p_bill) <> 'object' or length(p_bill::text) > 200000 then raise exception 'invalid_request: the bill is not readable'; end if;
  begin
    v_id := (p_bill->>'id')::uuid; v_total := (p_bill->>'total')::numeric; v_made := (p_bill->>'made_at')::timestamptz;
  exception when others then
    raise exception 'invalid_request: the bill is not readable';
  end;
  if v_id is null or v_total is null or v_total < 0 or v_total > 1000000000 or v_made is null then raise exception 'invalid_request: the bill is not readable'; end if;

  perform pg_advisory_xact_lock(hashtext('offline_bill' || v_id::text)); -- the same bill from two tabs
  select organization_id into v_org from offline_bills where id = v_id;
  if v_org is null then
    insert into offline_bills (id, organization_id, slip_no, made_at, made_by_name, customer_name, total, bill, status, uploaded_by)
    values (v_id, p_organization_id, left(coalesce(nullif(btrim(p_bill->>'slip_no'), ''), '?'), 30), v_made, left(p_bill->>'made_by_name', 200),
      nullif(left(btrim(coalesce(p_bill#>>'{new_customer,name}', p_bill->>'customer_name', '')), 200), ''), v_total, p_bill, 'attention', auth.uid());
    perform public._post_offline_bill(v_id);
  elsif v_org <> p_organization_id then
    raise exception 'invalid_request: this bill belongs to another shop';
  end if;
  return public._offline_bill_answer(v_id);
end;
$function$;

create or replace function public.retry_offline_bill(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare o offline_bills%rowtype;
begin
  select * into o from offline_bills where id = p_id;
  if o.id is null or not public._can_sell(o.organization_id) then raise exception 'not_found: bill not found'; end if;
  perform pg_advisory_xact_lock(hashtext('offline_bill' || p_id::text));
  select * into o from offline_bills where id = p_id;
  if o.status = 'attention' then perform public._post_offline_bill(p_id); end if;
  return public._offline_bill_answer(p_id);
end;
$function$;

create or replace function public.drop_offline_bill(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare o offline_bills%rowtype; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
begin
  select * into o from offline_bills where id = p_id for update;
  if o.id is null or not public._can_sell(o.organization_id) then raise exception 'not_found: bill not found'; end if;
  if not public.is_org_admin(o.organization_id) then raise exception 'not_authorized: only the owner or an admin can remove an offline bill'; end if;
  if o.status <> 'attention' then raise exception 'invalid_request: only a bill that needs attention can be removed'; end if;
  if v_reason is null or length(v_reason) < 3 then raise exception 'reason_needed: write why the bill is removed'; end if;
  update offline_bills set status = 'dropped', drop_reason = v_reason, dropped_by = auth.uid() where id = p_id;
  perform public._log(o.organization_id, 'deleted', 'offline bill', o.slip_no, jsonb_build_array(jsonb_build_object('field', 'amount', 'from', o.total, 'to', null)), v_reason);
end;
$function$;

revoke execute on function public._post_offline_bill(uuid), public._offline_bill_answer(uuid) from public, anon, authenticated;
revoke execute on function public.upload_offline_bill(uuid, jsonb), public.retry_offline_bill(uuid), public.drop_offline_bill(uuid, text) from public, anon;
grant execute on function public.upload_offline_bill(uuid, jsonb), public.retry_offline_bill(uuid), public.drop_offline_bill(uuid, text) to authenticated;

commit;

-- Check: table_ready = 1, functions_ready = 3
select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'offline_bills' and c.relrowsecurity) as table_ready,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('upload_offline_bill', 'retry_offline_bill', 'drop_offline_bill')) as functions_ready;
