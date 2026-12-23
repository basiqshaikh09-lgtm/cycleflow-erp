-- =====================================================================
-- CycleFlow: only owner, admin, manager and accountant can read expenses (24 Dec 2026)
-- Salaries, advances and bonuses are saved as expenses with the employee's name.
-- Until now any member of the shop (staff and mechanics too) could read the
-- expenses table directly. Nothing else changes. Safe to run more than once.
-- Run AFTER 2026-12-21-report-totals.sql (already run).
-- =====================================================================

begin;

drop policy if exists "members can view expenses" on public.expenses;
drop policy if exists "financial roles can view expenses" on public.expenses;
create policy "financial roles can view expenses" on public.expenses
  for select to authenticated
  using (exists (
    select 1 from public.org_members m
    where m.organization_id = expenses.organization_id
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin', 'manager', 'accountant')));

commit;

-- Check: exactly 1 row, "financial roles can view expenses"
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'expenses';
