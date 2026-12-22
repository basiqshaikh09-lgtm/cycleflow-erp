-- =====================================================================
-- CycleFlow: shop logo upload (23 Dec 2026)
--
-- The logo folder (storage bucket "shop-logos") had no rule that allowed
-- uploads, so every upload was refused, even for the owner.
-- This file:
--  * creates the bucket if it is missing, public (the logo must show on bills
--    and on shared bill links), images only (PNG, JPG, WEBP), up to 2 MB
--  * lets the OWNER or an ADMIN of a shop upload, replace and delete files only
--    inside that shop's own folder (shop-logos/<shop id>/...)
-- Anyone can view a logo by its link (it is printed on bills anyway).
-- Safe to run more than once.
-- =====================================================================

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-logos', 'shop-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- true when the signed-in person is the owner or an admin of the shop whose id is the folder name
create or replace function public._can_manage_logo(p_object_name text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from org_members m
    where m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
      and m.organization_id::text = split_part(coalesce(p_object_name, ''), '/', 1)
  );
$function$;

revoke execute on function public._can_manage_logo(text) from public, anon;
grant execute on function public._can_manage_logo(text) to authenticated;

drop policy if exists "shop logos: owners and admins can upload" on storage.objects;
create policy "shop logos: owners and admins can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'shop-logos' and public._can_manage_logo(name));

drop policy if exists "shop logos: owners and admins can replace" on storage.objects;
create policy "shop logos: owners and admins can replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'shop-logos' and public._can_manage_logo(name))
  with check (bucket_id = 'shop-logos' and public._can_manage_logo(name));

drop policy if exists "shop logos: owners and admins can delete" on storage.objects;
create policy "shop logos: owners and admins can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'shop-logos' and public._can_manage_logo(name));

-- needed by the app's "replace if it exists" upload; only for the shop's own folder
drop policy if exists "shop logos: owners and admins can list" on storage.objects;
create policy "shop logos: owners and admins can list" on storage.objects
  for select to authenticated
  using (bucket_id = 'shop-logos' and public._can_manage_logo(name));

commit;

-- Check: the bucket (public = true) and the 4 rules
select 'bucket' as what, id as name, public::text as detail from storage.buckets where id = 'shop-logos'
union all
select 'rule', policyname, cmd from pg_policies
where schemaname = 'storage' and tablename = 'objects' and policyname like 'shop logos:%'
order by 1, 2;
