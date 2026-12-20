-- =====================================================================
-- CycleFlow: lock the books (2026-12-09)
-- Run this ONLY AFTER 2026-12-09-hardening.sql, and only after the
-- "nothing writes to the books directly" check from the instructions
-- printed OK. Safe to run more than once.
--
-- After this, accounting rows can only be created through the app's
-- accounting functions (sales, purchases, payments, returns, expenses),
-- never by someone typing straight into the table from the browser.
-- Reading the books is not affected.
-- =====================================================================

drop policy if exists "members can insert journal entries" on journal_entries;
drop policy if exists "members can insert journal entry lines" on journal_entry_lines;
drop policy if exists "members can update journal entry lines" on journal_entry_lines;
