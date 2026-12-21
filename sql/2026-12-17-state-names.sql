-- =====================================================================
-- CycleFlow: one spelling for every Indian state
-- (rebuilt 21 Dec 2026 from the live database definitions)
--
-- GST decides "same state (CGST + SGST)" or "other state (IGST)" by comparing
-- the shop's state with the customer's or supplier's state, letter by letter.
-- "Karnataka", "KA" and "karnataka " must therefore all become "Karnataka".
--
-- What this does:
--  * a list of the 36 official state / union territory names (with GST codes)
--  * a cleaner that turns common spellings, short forms and GST codes into the
--    official name, and turns an empty state into "not set"
--  * cleans every shop, customer and supplier now, and every save from now on
--  * names it cannot recognise are left exactly as they are (listed at the end)
--
-- Bills already made are NOT changed (their GST type was saved on the bill).
-- Safe to run more than once.
-- =====================================================================

begin;

create table if not exists public.indian_states (
  name text primary key,
  gst_code text not null unique
);

alter table public.indian_states enable row level security;
drop policy if exists "anyone signed in can read states" on public.indian_states;
create policy "anyone signed in can read states" on public.indian_states
  for select to authenticated using (true);
grant select on public.indian_states to authenticated;

insert into public.indian_states (name, gst_code) values
  ('Jammu and Kashmir', '01'), ('Himachal Pradesh', '02'), ('Punjab', '03'), ('Chandigarh', '04'),
  ('Uttarakhand', '05'), ('Haryana', '06'), ('Delhi', '07'), ('Rajasthan', '08'), ('Uttar Pradesh', '09'),
  ('Bihar', '10'), ('Sikkim', '11'), ('Arunachal Pradesh', '12'), ('Nagaland', '13'), ('Manipur', '14'),
  ('Mizoram', '15'), ('Tripura', '16'), ('Meghalaya', '17'), ('Assam', '18'), ('West Bengal', '19'),
  ('Jharkhand', '20'), ('Odisha', '21'), ('Chhattisgarh', '22'), ('Madhya Pradesh', '23'), ('Gujarat', '24'),
  ('Dadra and Nagar Haveli and Daman and Diu', '26'), ('Maharashtra', '27'), ('Karnataka', '29'), ('Goa', '30'),
  ('Lakshadweep', '31'), ('Kerala', '32'), ('Tamil Nadu', '33'), ('Puducherry', '34'),
  ('Andaman and Nicobar Islands', '35'), ('Telangana', '36'), ('Andhra Pradesh', '37'), ('Ladakh', '38')
on conflict (name) do update set gst_code = excluded.gst_code;

-- Returns the official name, null for an empty value, or the value unchanged
-- (only tidied) when it cannot be recognised.
create or replace function public.normalize_state(p_state text)
returns text
language plpgsql
stable
set search_path to 'public'
as $function$
declare
  v_raw text := btrim(regexp_replace(coalesce(p_state, ''), '\s+', ' ', 'g'));
  v_key text;
begin
  if v_raw = '' then return null; end if;

  -- compare letters only: "Tamil-Nadu", "TAMIL NADU" and "tamilnadu" are the same
  v_key := regexp_replace(lower(replace(v_raw, '&', 'and')), '[^a-z0-9]', '', 'g');
  v_key := regexp_replace(v_key, '^(stateof|unionterritoryof)', '');
  v_key := regexp_replace(v_key, 'state$', '');

  return coalesce(case v_key
    -- GST state codes
    when '01' then 'Jammu and Kashmir' when '1' then 'Jammu and Kashmir'
    when '02' then 'Himachal Pradesh' when '2' then 'Himachal Pradesh'
    when '03' then 'Punjab' when '3' then 'Punjab'
    when '04' then 'Chandigarh' when '4' then 'Chandigarh'
    when '05' then 'Uttarakhand' when '5' then 'Uttarakhand'
    when '06' then 'Haryana' when '6' then 'Haryana'
    when '07' then 'Delhi' when '7' then 'Delhi'
    when '08' then 'Rajasthan' when '8' then 'Rajasthan'
    when '09' then 'Uttar Pradesh' when '9' then 'Uttar Pradesh'
    when '10' then 'Bihar' when '11' then 'Sikkim' when '12' then 'Arunachal Pradesh'
    when '13' then 'Nagaland' when '14' then 'Manipur' when '15' then 'Mizoram'
    when '16' then 'Tripura' when '17' then 'Meghalaya' when '18' then 'Assam'
    when '19' then 'West Bengal' when '20' then 'Jharkhand' when '21' then 'Odisha'
    when '22' then 'Chhattisgarh' when '23' then 'Madhya Pradesh' when '24' then 'Gujarat'
    when '25' then 'Dadra and Nagar Haveli and Daman and Diu'
    when '26' then 'Dadra and Nagar Haveli and Daman and Diu'
    when '27' then 'Maharashtra' when '29' then 'Karnataka' when '30' then 'Goa'
    when '31' then 'Lakshadweep' when '32' then 'Kerala' when '33' then 'Tamil Nadu'
    when '34' then 'Puducherry' when '35' then 'Andaman and Nicobar Islands'
    when '36' then 'Telangana' when '37' then 'Andhra Pradesh' when '28' then 'Andhra Pradesh' when '38' then 'Ladakh'
    -- short forms and old or common spellings
    when 'jk' then 'Jammu and Kashmir' when 'jandk' then 'Jammu and Kashmir' when 'jammukashmir' then 'Jammu and Kashmir'
    when 'hp' then 'Himachal Pradesh' when 'himachal' then 'Himachal Pradesh'
    when 'pb' then 'Punjab'
    when 'ch' then 'Chandigarh' when 'chd' then 'Chandigarh'
    when 'uk' then 'Uttarakhand' when 'uttaranchal' then 'Uttarakhand' when 'uttrakhand' then 'Uttarakhand'
    when 'hr' then 'Haryana'
    when 'dl' then 'Delhi' when 'newdelhi' then 'Delhi' when 'nctofdelhi' then 'Delhi' when 'nctdelhi' then 'Delhi' when 'delhinct' then 'Delhi'
    when 'rj' then 'Rajasthan'
    when 'up' then 'Uttar Pradesh'
    when 'br' then 'Bihar'
    when 'sk' then 'Sikkim'
    when 'ar' then 'Arunachal Pradesh' when 'arunachal' then 'Arunachal Pradesh'
    when 'nl' then 'Nagaland'
    when 'mn' then 'Manipur'
    when 'mz' then 'Mizoram'
    when 'tr' then 'Tripura'
    when 'ml' then 'Meghalaya'
    when 'as' then 'Assam'
    when 'wb' then 'West Bengal' when 'bengal' then 'West Bengal'
    when 'jh' then 'Jharkhand'
    when 'od' then 'Odisha' when 'or' then 'Odisha' when 'orissa' then 'Odisha'
    when 'cg' then 'Chhattisgarh' when 'ct' then 'Chhattisgarh' when 'chattisgarh' then 'Chhattisgarh' when 'chhatisgarh' then 'Chhattisgarh'
    when 'mp' then 'Madhya Pradesh'
    when 'gj' then 'Gujarat' when 'gujrat' then 'Gujarat'
    when 'dnhdd' then 'Dadra and Nagar Haveli and Daman and Diu' when 'dnh' then 'Dadra and Nagar Haveli and Daman and Diu'
    when 'dd' then 'Dadra and Nagar Haveli and Daman and Diu' when 'dadraandnagarhaveli' then 'Dadra and Nagar Haveli and Daman and Diu'
    when 'damananddiu' then 'Dadra and Nagar Haveli and Daman and Diu'
    when 'mh' then 'Maharashtra' when 'maharastra' then 'Maharashtra'
    when 'ka' then 'Karnataka' when 'kar' then 'Karnataka' when 'karnatak' then 'Karnataka' when 'karanataka' then 'Karnataka'
    when 'ga' then 'Goa'
    when 'ld' then 'Lakshadweep' when 'lakshadweepislands' then 'Lakshadweep'
    when 'kl' then 'Kerala' when 'kerela' then 'Kerala'
    when 'tn' then 'Tamil Nadu' when 'tamilnad' then 'Tamil Nadu'
    when 'py' then 'Puducherry' when 'pondicherry' then 'Puducherry' when 'pondy' then 'Puducherry'
    when 'an' then 'Andaman and Nicobar Islands' when 'andamanandnicobar' then 'Andaman and Nicobar Islands' when 'andaman' then 'Andaman and Nicobar Islands'
    when 'ts' then 'Telangana' when 'tg' then 'Telangana' when 'telengana' then 'Telangana' when 'telanagana' then 'Telangana'
    when 'ap' then 'Andhra Pradesh' when 'andhra' then 'Andhra Pradesh'
    when 'la' then 'Ladakh'
    else null end,
    -- the official name itself, in any capitals or spacing
    (select s.name from indian_states s
      where regexp_replace(lower(replace(s.name, '&', 'and')), '[^a-z0-9]', '', 'g') = v_key limit 1),
    v_raw);
end;
$function$;

grant execute on function public.normalize_state(text) to authenticated;

-- Cleans the state on every save. Customers and suppliers: an empty state
-- becomes "not set" (an empty text was being treated as another state).
create or replace function public._state_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if tg_table_name = 'organizations' then
    new.state := coalesce(public.normalize_state(new.state), '');
  else
    new.state := public.normalize_state(new.state);
  end if;
  return new;
end;
$function$;

drop trigger if exists organizations_state_guard on public.organizations;
create trigger organizations_state_guard before insert or update of state on public.organizations
  for each row execute function public._state_guard();
drop trigger if exists customers_state_guard on public.customers;
create trigger customers_state_guard before insert or update of state on public.customers
  for each row execute function public._state_guard();
drop trigger if exists suppliers_state_guard on public.suppliers;
create trigger suppliers_state_guard before insert or update of state on public.suppliers
  for each row execute function public._state_guard();

-- Clean what is already saved (only rows that change are touched)
update public.organizations set state = coalesce(public.normalize_state(state), '')
  where state is distinct from coalesce(public.normalize_state(state), '');
update public.customers set state = public.normalize_state(state)
  where state is distinct from public.normalize_state(state);
update public.suppliers set state = public.normalize_state(state)
  where state is distinct from public.normalize_state(state);

commit;

-- Check: any state names that could not be recognised (please fix these by hand
-- in the app). No rows = everything is clean.
select 'shop' as kind, name, state from public.organizations
  where state <> '' and state not in (select name from public.indian_states)
union all
select 'customer', name, state from public.customers
  where state is not null and state not in (select name from public.indian_states)
union all
select 'supplier', name, state from public.suppliers
  where state is not null and state not in (select name from public.indian_states)
order by 1, 2;
