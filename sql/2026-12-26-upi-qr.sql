-- CycleFlow: UPI QR (26 Dec 2026). Run after 2026-12-25-history-and-month-lock.sql. Safe to run again.
--
-- Saves the shop's own UPI ID. The app only draws a QR from it; money goes straight to the shop.
-- Because a changed ID would send customers' money to someone else:
--   * only the OWNER can add, change or remove it (not admins, not staff)
--   * every change is written to the activity history
begin;

alter table public.organizations add column if not exists upi_id text;
alter table public.organizations drop constraint if exists organizations_upi_id_check;
alter table public.organizations add constraint organizations_upi_id_check
  check (upi_id is null or upi_id ~ '^[a-z0-9][a-z0-9._-]{1,98}@[a-z][a-z0-9]{1,63}$');

create or replace function public._upi_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  new.upi_id := nullif(lower(btrim(new.upi_id)), '');
  if new.upi_id is not distinct from (case when tg_op = 'UPDATE' then old.upi_id end) then return new; end if;
  if current_user in ('authenticated', 'anon') and not exists (
    select 1 from org_members where organization_id = new.id and user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'upi_owner_only: only the owner can change the UPI ID';
  end if;
  return new;
end;
$function$;
revoke execute on function public._upi_guard() from public, anon, authenticated;
drop trigger if exists upi_guard on public.organizations;
create trigger upi_guard before insert or update on public.organizations for each row execute function public._upi_guard();

drop trigger if exists audit_upi on public.organizations;
create trigger audit_upi after update on public.organizations for each row execute function public._audit('shop settings', 'name', 'upi_id');

commit;

-- Check: upi_ready = 1, guards = 2
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'organizations' and column_name = 'upi_id') as upi_ready,
       (select count(*) from pg_trigger where tgname in ('upi_guard', 'audit_upi') and tgrelid = 'public.organizations'::regclass) as guards;
