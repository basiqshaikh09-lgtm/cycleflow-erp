-- =====================================================================
-- CycleFlow: supplier bill photos - who can open them, and upload limits (24 Dec 2026)
-- Run AFTER 2026-12-24-employee-limits.sql.
-- * Before: any team login (staff and mechanics too) could open, add or delete the
--   photos and PDFs of supplier bills. Now only owner, admin, manager and accountant,
--   the same people who can see Purchases.
-- * Uploads: photos (JPG, PNG, WEBP, HEIC) and PDF only, up to 10 MB each.
-- * Files already uploaded are not touched.
-- Also creates the two private file buckets if they are missing (for a rebuilt database).
-- Safe to run more than once.
-- =====================================================================

begin;

insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('purchase-bills', 'purchase-bills', false) on conflict (id) do nothing;
update storage.buckets
  set public = false, file_size_limit = 10485760,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
  where id = 'purchase-bills';

drop policy if exists "members can view purchase bill files" on storage.objects;
drop policy if exists "members can upload purchase bill files" on storage.objects;
drop policy if exists "members can delete purchase bill files" on storage.objects;
drop policy if exists "purchase bills: office can view" on storage.objects;
drop policy if exists "purchase bills: office can upload" on storage.objects;
drop policy if exists "purchase bills: office can delete" on storage.objects;

-- the first folder of every file is the shop's id
create policy "purchase bills: office can view" on storage.objects for select to authenticated
  using (bucket_id = 'purchase-bills' and (storage.foldername(name))[1] in (select x::text from public._office_org_ids() x));
create policy "purchase bills: office can upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'purchase-bills' and (storage.foldername(name))[1] in (select x::text from public._office_org_ids() x));
create policy "purchase bills: office can delete" on storage.objects for delete to authenticated
  using (bucket_id = 'purchase-bills' and (storage.foldername(name))[1] in (select x::text from public._office_org_ids() x));

commit;

-- Check: rules = 3, limit_mb = 10, is_private = true
select (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'purchase bills: office can %') as rules,
       (select file_size_limit / 1048576 from storage.buckets where id = 'purchase-bills') as limit_mb,
       (select not public from storage.buckets where id = 'purchase-bills') as is_private;
