-- =====================================================================
-- CycleFlow: restore a shop from its backup file (24 Dec 2026)
-- Run AFTER 2026-12-24-safety-and-stock-loss.sql.
--
-- Settings -> Backup -> "Restore from a backup file" (owner only).
-- * Works only into an EMPTY shop, so it can never overwrite real data.
--   (Create a new shop first, then restore into it.)
-- * The file is sent in parts into a private waiting area. Then everything is put in
--   place in ONE step: either all of it, or nothing.
-- * Every record gets a new id and is tied to this shop only. A link in the file to
--   anything that is not in the file is dropped, so a changed file cannot reach
--   another shop's data.
-- * Bill numbers and barcodes continue after the highest one in the backup.
-- * Not in a backup: logins and team members, the logo file, photos of supplier bills.
-- Safe to run more than once.
-- =====================================================================

begin;

create table if not exists public.restore_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null,
  row_count int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.restore_rows (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.restore_jobs(id) on delete cascade,
  tbl text not null,
  data jsonb not null
);
create index if not exists restore_rows_job on public.restore_rows (job_id, tbl, id);
create table if not exists public.restore_ids (
  job_id uuid not null references public.restore_jobs(id) on delete cascade,
  old_id uuid not null,
  new_id uuid not null default gen_random_uuid(),
  primary key (job_id, old_id)
);
alter table public.restore_jobs enable row level security;
alter table public.restore_rows enable row level security;
alter table public.restore_ids enable row level security;
revoke all on table public.restore_jobs, public.restore_rows, public.restore_ids from public, anon, authenticated;

-- the order matters: a record comes after everything it points to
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
    'warehouse_stock', 'stock_ledger', 'journal_entries', 'journal_entry_lines', 'opening_balances'];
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
     or exists (select 1 from leads where organization_id = p_org) or exists (select 1 from coupons where organization_id = p_org) then
    raise exception 'restore_not_empty: this shop already has records';
  end if;
end;
$function$;

create or replace function public.can_restore_backup(p_organization_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  perform public._restore_check(p_organization_id);
  return true;
exception when others then
  return false;
end;
$function$;

create or replace function public.start_restore(p_organization_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v uuid;
begin
  perform public._restore_check(p_organization_id);
  delete from restore_jobs where organization_id = p_organization_id or created_at < now() - interval '1 day';
  insert into restore_jobs (organization_id, created_by) values (p_organization_id, auth.uid()) returning id into v;
  return v;
end;
$function$;

create or replace function public.upload_restore_rows(p_job_id uuid, p_table text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path to 'public'
set statement_timeout to '60s'
as $function$
declare v_n int; v_total int;
begin
  if not exists (select 1 from restore_jobs where id = p_job_id and created_by = auth.uid()) then
    raise exception 'not_found: this restore was not found, start again';
  end if;
  if not (p_table = any (public._restore_tables() || array['organizations', 'invoice_counters', 'barcode_counters'])) then
    raise exception 'invalid_request: unknown sheet %', p_table;
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1000 then
    raise exception 'invalid_request: too many rows in one part';
  end if;
  insert into restore_rows (job_id, tbl, data) select p_job_id, p_table, x from jsonb_array_elements(p_rows) x where jsonb_typeof(x) = 'object';
  get diagnostics v_n = row_count;
  update restore_jobs set row_count = row_count + v_n where id = p_job_id returning row_count into v_total;
  if v_total > 500000 then raise exception 'restore_too_big: this backup is too big to restore here'; end if;
  return v_n;
end;
$function$;

-- old ids inside a text (for example the key "sale:<id>") become the new ids
create or replace function public._restore_text(p_job uuid, p_text text)
returns text
language plpgsql
stable
set search_path to 'public'
as $function$
declare m text; v_new uuid; v text := p_text;
begin
  for m in select distinct x[1] from regexp_matches(p_text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'g') x loop
    select new_id into v_new from restore_ids where job_id = p_job and old_id = m::uuid;
    if v_new is not null then v := replace(v, m, v_new::text); end if;
  end loop;
  return v;
end;
$function$;

create or replace function public.finish_restore(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
set statement_timeout to '140s'
as $function$
declare
  j restore_jobs%rowtype; t text; c record; v_cols text; v_exprs text; v_val text; v_n int; v_expected int;
  v_counts jsonb := '{}'::jsonb; o jsonb; v_diff numeric;
begin
  select * into j from restore_jobs where id = p_job_id and created_by = auth.uid() for update;
  if j.id is null then raise exception 'not_found: this restore was not found, start again'; end if;
  perform 1 from organizations where id = j.organization_id for update;
  perform public._restore_check(j.organization_id);
  if not exists (select 1 from restore_rows where job_id = j.id and tbl = 'organizations') then
    raise exception 'restore_bad_file: the Shop sheet is missing, so this is not a full backup';
  end if;

  -- tells the triggers to keep saved amounts exactly as they are in the backup (this transaction only)
  perform set_config('cycleflow.restoring', 'on', true);

  insert into restore_ids (job_id, old_id)
  select distinct j.id, (data->>'id')::uuid from restore_rows
  where job_id = j.id and tbl <> 'organizations' and data->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  on conflict do nothing;

  -- things a new shop may have made by itself
  delete from warehouses where organization_id = j.organization_id;
  delete from chart_of_accounts where organization_id = j.organization_id;
  delete from expense_categories where organization_id = j.organization_id;
  delete from opening_balances where organization_id = j.organization_id;

  foreach t in array public._restore_tables() loop
    select count(*) into v_expected from restore_rows where job_id = j.id and tbl = t;
    continue when v_expected = 0;
    v_cols := ''; v_exprs := '';
    for c in
      select a.attname as col, format_type(a.atttypid, a.atttypmod) as typ, a.attnotnull as nn, pg_get_expr(d.adbin, d.adrelid) as def,
             exists (select 1 from pg_constraint k where k.conrelid = a.attrelid and k.contype = 'f'
                       and a.attnum = any (k.conkey) and k.confrelid = 'auth.users'::regclass)
               or a.attname in ('created_by', 'updated_by', 'marked_by', 'cancelled_by', 'changed_by', 'uploaded_by') as is_user
      from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = ('public.' || t)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
        and (a.attname = 'organization_id' or exists (select 1 from restore_rows r where r.job_id = j.id and r.tbl = t and r.data ? a.attname))
      order by a.attnum
    loop
      if c.col = 'organization_id' then v_val := quote_literal(j.organization_id) || '::uuid';
      elsif c.is_user then v_val := case when c.nn then quote_literal(auth.uid()) || '::uuid' else 'null::uuid' end;
      elsif c.typ = 'uuid' then
        v_val := format('(select m.new_id from restore_ids m where m.job_id = %L and m.old_id = nullif(r.data->>%L, '''')::uuid)', j.id, c.col);
      elsif c.typ = 'text' then
        v_val := format('case when r.data->>%1$L ~ ''[0-9a-f]{8}-[0-9a-f]{4}-'' then public._restore_text(%2$L, r.data->>%1$L) else r.data->>%1$L end', c.col, j.id);
        if c.nn then v_val := format('coalesce(%s, %s)', v_val, coalesce(c.def, '''''')); end if;
      else
        v_val := format('nullif(r.data->>%L, '''')::%s', c.col, c.typ);
        if c.nn and c.def is not null then v_val := format('coalesce(%s, %s)', v_val, c.def); end if;
      end if;
      v_cols := v_cols || case when v_cols = '' then '' else ', ' end || quote_ident(c.col);
      v_exprs := v_exprs || case when v_exprs = '' then '' else ', ' end || v_val;
    end loop;
    begin
      execute format('insert into public.%I (%s) select %s from public.restore_rows r where r.job_id = %L and r.tbl = %L order by r.id', t, v_cols, v_exprs, j.id, t);
      get diagnostics v_n = row_count;
    exception when others then
      raise exception 'restore_failed: sheet % could not be loaded (%)', t, sqlerrm;
    end;
    v_counts := v_counts || jsonb_build_object(t, v_n);
  end loop;

  -- repairs from a backup made before 24 Dec 2026 had GST added on top
  if not exists (select 1 from restore_rows where job_id = j.id and tbl = 'repair_tickets' and data ? 'price_mode') then
    update repair_tickets set price_mode = 'exclusive' where organization_id = j.organization_id;
  end if;

  -- shop details (the owner and the shop's own id stay as they are)
  select data into o from restore_rows where job_id = j.id and tbl = 'organizations' order by id limit 1;
  update organizations set
    name = coalesce(nullif(o->>'name', ''), name), owner_name = coalesce(o->>'owner_name', owner_name), email = coalesce(o->>'email', email),
    phone = coalesce(o->>'phone', phone), gst_number = coalesce(o->>'gst_number', gst_number), address = coalesce(o->>'address', address),
    city = coalesce(o->>'city', city), state = coalesce(o->>'state', state), pincode = coalesce(o->>'pincode', pincode),
    currency = coalesce(nullif(o->>'currency', ''), currency), timezone = coalesce(nullif(o->>'timezone', ''), timezone),
    invoice_prefix = coalesce(nullif(o->>'invoice_prefix', ''), invoice_prefix), invoice_footer_text = coalesce(o->>'invoice_footer_text', invoice_footer_text)
  where id = j.organization_id;

  -- numbering continues after the highest number used, or the saved counter if that is higher
  delete from invoice_counters where organization_id = j.organization_id;
  insert into invoice_counters (organization_id, counter_type, next_value)
  select j.organization_id, x.ct, max(x.nv) from (
    select data->>'counter_type' as ct, (data->>'next_value')::bigint as nv from restore_rows where job_id = j.id and tbl = 'invoice_counters'
    union all select case s.type when 'invoice' then 'sales_invoice' else s.type end, coalesce(substring(s.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from sales_invoices s where s.organization_id = j.organization_id and s.type <> 'opening'
    union all select case when p.is_opening then 'opening_due' else 'purchase_invoice' end, coalesce(substring(p.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from purchase_invoices p where p.organization_id = j.organization_id
    union all select 'opening_due', coalesce(substring(s.invoice_number from '-(\d{1,9})$')::bigint, 0) + 1 from sales_invoices s where s.organization_id = j.organization_id and s.type = 'opening'
    union all select 'purchase_order', coalesce(substring(p.po_number from '-(\d{1,9})$')::bigint, 0) + 1 from purchase_orders p where p.organization_id = j.organization_id
    union all select 'credit_note', coalesce(substring(n.credit_note_number from '-(\d{1,9})$')::bigint, 0) + 1 from credit_notes n where n.organization_id = j.organization_id
    union all select 'debit_note', coalesce(substring(n.debit_note_number from '-(\d{1,9})$')::bigint, 0) + 1 from debit_notes n where n.organization_id = j.organization_id
  ) x where x.ct is not null and x.nv is not null group by x.ct;

  delete from barcode_counters where organization_id = j.organization_id;
  insert into barcode_counters (organization_id, last_value)
  select j.organization_id, greatest(
    coalesce((select max((data->>'last_value')::bigint) from restore_rows where job_id = j.id and tbl = 'barcode_counters'), 0),
    coalesce((select max(substring(barcode from 2 for 11)::bigint) from products
              where organization_id = j.organization_id and barcode ~ '^20[0-9]{11}$'), 0));

  select coalesce(sum(l.debit) - sum(l.credit), 0) into v_diff
  from journal_entry_lines l join journal_entries e on e.id = l.journal_entry_id where e.organization_id = j.organization_id;

  perform set_config('cycleflow.restoring', '', true);
  delete from restore_jobs where id = j.id;
  return jsonb_build_object('counts', v_counts, 'books_difference', round(v_diff, 2));
end;
$function$;

revoke execute on function public._restore_tables(), public._restore_check(uuid), public._restore_text(uuid, text) from public, anon, authenticated;
revoke execute on function public.can_restore_backup(uuid), public.start_restore(uuid), public.upload_restore_rows(uuid, text, jsonb), public.finish_restore(uuid) from public, anon;
grant execute on function public.can_restore_backup(uuid), public.start_restore(uuid), public.upload_restore_rows(uuid, text, jsonb), public.finish_restore(uuid) to authenticated;

-- these two triggers work out amounts on a new row; during a restore the saved amounts are kept
create or replace function public._sale_item_cost_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    if coalesce(current_setting('cycleflow.restoring', true), '') = 'on' and new.unit_cost is not null then return new; end if;
    select coalesce(purchase_price, 0) into new.unit_cost from products where id = new.product_id;
    new.unit_cost := coalesce(new.unit_cost, 0);
  else
    new.unit_cost := coalesce(old.unit_cost, new.unit_cost); -- a saved cost never changes; a missing one can be filled
  end if;
  return new;
end;
$function$;
revoke execute on function public._sale_item_cost_guard() from public, anon, authenticated;

create or replace function public._repair_amounts()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare v_gross numeric; v_net numeric;
begin
  if coalesce(current_setting('cycleflow.restoring', true), '') = 'on' and current_user not in ('authenticated', 'anon') then
    new.price_mode := coalesce(new.price_mode, 'exclusive'); -- a backup made before the repair change
    return new;
  end if;

  -- a person using the app directly may create a ticket and change its status or notes, not its amounts
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.actual_cost := 0; new.discount := 0; new.price_mode := 'inclusive';
    elsif (new.organization_id, new.actual_cost, new.labor_cost, new.discount, new.price_mode, new.tax_percent, new.tax_amount)
       is distinct from (old.organization_id, old.actual_cost, old.labor_cost, old.discount, old.price_mode, old.tax_percent, old.tax_amount) then
      raise exception 'not_authorized: repair amounts change only through parts, discount and GST';
    end if;
  end if;

  if tg_op = 'UPDATE' and (new.actual_cost, new.labor_cost, new.discount, new.price_mode, new.tax_percent, new.tax_amount)
     is not distinct from (old.actual_cost, old.labor_cost, old.discount, old.price_mode, old.tax_percent, old.tax_amount) then
    return new;
  end if;

  if coalesce(new.labor_cost, 0) < 0 then raise exception 'invalid_amount: labour cannot be negative'; end if;
  if new.tax_percent not in (0, 5, 18, 40) then raise exception 'invalid_tax_rate: % is not a valid GST rate', new.tax_percent; end if;
  v_gross := coalesce(new.labor_cost, 0) + coalesce(new.actual_cost, 0);
  if new.discount < 0 or new.discount > v_gross then
    raise exception 'invalid_discount: the discount is more than the repair amount';
  end if;
  v_net := v_gross - new.discount;
  new.tax_amount := case when new.price_mode = 'inclusive'
    then 2 * round(v_net * new.tax_percent / (100 + new.tax_percent) / 2)  -- even, so CGST = SGST (same as POS)
    else v_net * new.tax_percent / 100 end;
  return new;
end;
$function$;
revoke execute on function public._repair_amounts() from public, anon, authenticated;

commit;

-- Check: restore_ready = 4
select count(*) as restore_ready from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('can_restore_backup', 'start_restore', 'upload_restore_rows', 'finish_restore');
