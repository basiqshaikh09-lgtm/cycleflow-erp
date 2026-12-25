-- CycleFlow: counter screen (27 Dec 2026). Run after 2026-12-26-upi-qr.sql. Safe to run again.
--
-- A spare phone or second monitor that faces the customer and shows the UPI QR of the current bill.
--   * The phone has no login. It holds one long secret code, and with it can only READ:
--     shop name, what to show, the amount and the shop's UPI ID.
--   * The UPI ID always comes from the shop's settings (owner only), never from the billing computer.
--   * Only a fingerprint (hash) of the secret code is saved here.
--   * Disconnecting deletes the row, and the phone stops working at once.
begin;

create table if not exists public.counter_screens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  token_hash text not null unique,
  state text not null default 'idle' check (state in ('idle', 'pay', 'thanks')),
  amount numeric(12, 2) check (amount is null or amount > 0),
  changed_at timestamptz not null default now(),
  last_seen_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists counter_screens_org on public.counter_screens (organization_id);
alter table public.counter_screens enable row level security;
revoke all on public.counter_screens from public, anon, authenticated;
grant select (id, organization_id, name, last_seen_at, created_at) on public.counter_screens to authenticated;
drop policy if exists "sellers see their counter screens" on public.counter_screens;
create policy "sellers see their counter screens" on public.counter_screens for select to authenticated
  using (organization_id in (select organization_id from public.org_members where user_id = auth.uid() and role in ('owner', 'admin', 'manager', 'staff')));

create or replace function public._can_sell(p_org uuid)
returns boolean language sql stable security definer set search_path to 'public'
as $function$ select exists (select 1 from org_members where organization_id = p_org and user_id = auth.uid() and role in ('owner', 'admin', 'manager', 'staff')); $function$;
revoke execute on function public._can_sell(uuid) from public, anon, authenticated;

-- billing computer: make a new screen. The secret code is returned once and never again.
create or replace function public.connect_counter_screen(p_organization_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v_token text; v_id uuid; v_name text; n int;
begin
  if not public._can_sell(p_organization_id) then raise exception 'not_authorized: you cannot connect a counter screen'; end if;
  perform pg_advisory_xact_lock(hashtext('counter_screens' || p_organization_id::text));
  delete from counter_screens where organization_id = p_organization_id and last_seen_at is null and created_at < now() - interval '1 hour'; -- codes nobody scanned
  if (select count(*) from counter_screens where organization_id = p_organization_id) >= 10 then
    raise exception 'too_many_screens: disconnect an old screen first';
  end if;
  n := 1;
  while exists (select 1 from counter_screens where organization_id = p_organization_id and name = 'Screen ' || n) loop n := n + 1; end loop;
  v_name := 'Screen ' || n;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into counter_screens (organization_id, name, token_hash, created_by)
    values (p_organization_id, v_name, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid()) returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'token', v_token);
end;
$function$;

-- billing computer: what the customer should see now
create or replace function public.set_counter_screen(p_screen_id uuid, p_state text, p_amount numeric default null)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v counter_screens;
begin
  select * into v from counter_screens where id = p_screen_id;
  if v.id is null or not public._can_sell(v.organization_id) then return jsonb_build_object('connected', false); end if;
  if p_state is null or p_state not in ('idle', 'pay', 'thanks') then raise exception 'invalid_request: unknown screen state'; end if;
  if p_state = 'pay' and (p_amount is null or p_amount <= 0 or p_amount > 10000000) then raise exception 'invalid_request: the amount is not valid'; end if;
  update counter_screens set state = p_state, amount = case when p_state = 'pay' then round(p_amount, 2) end, changed_at = now() where id = v.id;
  return jsonb_build_object('connected', true, 'seen', coalesce(v.last_seen_at > now() - interval '60 seconds', false));
end;
$function$;

create or replace function public.disconnect_counter_screen(p_screen_id uuid)
returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  delete from counter_screens where id = p_screen_id and public._can_sell(organization_id);
end;
$function$;

-- the customer-facing phone: no login, only its secret code
create or replace function public.read_counter_screen(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare v counter_screens; o organizations; v_state text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into v from counter_screens where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if v.id is null then return null; end if;
  if v.last_seen_at is null or v.last_seen_at < now() - interval '20 seconds' then
    update counter_screens set last_seen_at = now() where id = v.id;
  end if;
  select * into o from organizations where id = v.organization_id;
  -- the billing computer repeats "pay" every minute; if it goes silent (closed, no internet), the old QR must not stay
  v_state := case when v.state = 'pay' and (v.changed_at < now() - interval '3 minutes' or o.upi_id is null) then 'idle'
                  when v.state = 'thanks' and v.changed_at < now() - interval '15 seconds' then 'idle' else v.state end;
  return jsonb_build_object('id', v.id, 'shop', o.name, 'state', v_state)
    || case when v_state = 'pay' then jsonb_build_object('amount', v.amount, 'upi_id', o.upi_id) else '{}'::jsonb end;
end;
$function$;

revoke execute on function public.connect_counter_screen(uuid), public.set_counter_screen(uuid, text, numeric), public.disconnect_counter_screen(uuid) from public, anon;
grant execute on function public.connect_counter_screen(uuid), public.set_counter_screen(uuid, text, numeric), public.disconnect_counter_screen(uuid) to authenticated;
revoke execute on function public.read_counter_screen(text) from public;
grant execute on function public.read_counter_screen(text) to anon, authenticated;

commit;

-- Check: screens_ready = 1, functions_ready = 4
select (select count(*) from pg_tables where schemaname = 'public' and tablename = 'counter_screens' and rowsecurity) as screens_ready,
       (select count(*) from pg_proc where proname in ('connect_counter_screen', 'set_counter_screen', 'disconnect_counter_screen', 'read_counter_screen')) as functions_ready;
