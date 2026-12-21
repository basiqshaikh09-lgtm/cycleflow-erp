-- =====================================================================
-- CycleFlow: correct old accounting entries made before the December fixes
-- (21 Dec 2026, for Godwin Cycles Trading; it finds the entries by itself)
--
-- 1. GST on old sales was booked as Sales Revenue (4000) instead of GST
--    Payable (2100). GST on old purchases was booked into Inventory (1200)
--    instead of GST Input Credit (1300). For each such entry, two lines are
--    ADDED to the original entry (same date), moving exactly the GST on the
--    bill to the right account. The original lines are not changed.
-- 2. On three August bills the customer paid a little more than the bill
--    (INV-202608-00004: Rs 101.05, INV-202608-00009 and -00010: Rs 0.0035).
--    The extra money was booked into Cash with nothing on the other side.
--    As decided by the owner on 21 Dec 2026, it is added as sales income.
-- Every corrected entry is marked "(corrected 21 Dec 2026 ...)".
--
-- Only accounting entries change. Bills, stock, GST report, P&L and Tally
-- export are not affected (they read the bills, not these entries).
-- Safe to run more than once: an entry that is already corrected is skipped.
-- =====================================================================

begin;

do $fix$
declare
  r record;
  v_sales uuid; v_gst_out uuid; v_inventory uuid; v_gst_in uuid; v_diff numeric;
  n_sales int := 0; n_purchases int := 0; n_extra int := 0;
begin
  -- 1a. Sales: move GST from Sales Revenue to GST Payable
  for r in
    select e.id, e.organization_id, s.tax
    from journal_entries e
    join sales_invoices s on s.id = e.reference_id
    where e.reference_type = 'sales_invoice'
      and coalesce(s.tax, 0) > 0
      and not exists (
        select 1 from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
        where l.journal_entry_id = e.id and a.code = '2100')
      -- only when the whole bill, GST included, was booked as Sales
      and (select coalesce(sum(l.credit - l.debit), 0) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
           where l.journal_entry_id = e.id and a.code = '4000') >= s.total - 1
  loop
    select id into v_sales from chart_of_accounts where organization_id = r.organization_id and code = '4000';
    select id into v_gst_out from chart_of_accounts where organization_id = r.organization_id and code = '2100';
    if v_sales is null or v_gst_out is null then
      raise exception 'account 4000 or 2100 missing for shop %', r.organization_id;
    end if;
    insert into journal_entry_lines (journal_entry_id, account_id, debit, credit) values
      (r.id, v_sales, r.tax, 0),
      (r.id, v_gst_out, 0, r.tax);
    update journal_entries
      set description = coalesce(description, '') || ' (corrected 21 Dec 2026: GST moved from Sales to GST Payable)'
      where id = r.id;
    n_sales := n_sales + 1;
  end loop;

  -- 1b. Purchases: move GST from Inventory to GST Input Credit
  for r in
    select e.id, e.organization_id, p.tax
    from journal_entries e
    join purchase_invoices p on p.id = e.reference_id
    where e.reference_type = 'purchase_invoice'
      and coalesce(p.tax, 0) > 0
      and not exists (
        select 1 from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
        where l.journal_entry_id = e.id and a.code = '1300')
      -- only when the whole bill, GST included, was booked into Inventory
      and (select coalesce(sum(l.debit - l.credit), 0) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
           where l.journal_entry_id = e.id and a.code = '1200') >= p.total - 1
  loop
    select id into v_inventory from chart_of_accounts where organization_id = r.organization_id and code = '1200';
    select id into v_gst_in from chart_of_accounts where organization_id = r.organization_id and code = '1300';
    if v_inventory is null or v_gst_in is null then
      raise exception 'account 1200 or 1300 missing for shop %', r.organization_id;
    end if;
    insert into journal_entry_lines (journal_entry_id, account_id, debit, credit) values
      (r.id, v_gst_in, r.tax, 0),
      (r.id, v_inventory, 0, r.tax);
    update journal_entries
      set description = coalesce(description, '') || ' (corrected 21 Dec 2026: GST moved from Inventory to GST Input Credit)'
      where id = r.id;
    n_purchases := n_purchases + 1;
  end loop;

  -- 2. Extra money paid on the three August bills -> sales income (owner's decision)
  for r in
    select e.id, e.organization_id, s.invoice_number
    from journal_entries e
    join sales_invoices s on s.id = e.reference_id
    join organizations o on o.id = e.organization_id
    where e.reference_type = 'sales_invoice'
      and o.name = 'Godwin Cycles Trading'
      and s.invoice_number in ('INV-202608-00004', 'INV-202608-00009', 'INV-202608-00010')
  loop
    select coalesce(sum(debit), 0) - coalesce(sum(credit), 0) into v_diff
    from journal_entry_lines where journal_entry_id = r.id;
    if v_diff > 0 and v_diff <= 200 then
      select id into v_sales from chart_of_accounts where organization_id = r.organization_id and code = '4000';
      insert into journal_entry_lines (journal_entry_id, account_id, debit, credit) values (r.id, v_sales, 0, v_diff);
      update journal_entries
        set description = coalesce(description, '') || ' (corrected 21 Dec 2026: extra paid by customer, ' || v_diff::text || ', added as sales income)'
        where id = r.id;
      n_extra := n_extra + 1;
    end if;
  end loop;

  raise notice 'Corrected: % sales entries, % purchase entries, % extra payments', n_sales, n_purchases, n_extra;
end
$fix$;

commit;

-- Check: every shop's total debits and credits, and how many entries still have a problem.
-- Expected: difference 0, unbalanced_entries 0, gst_problems 0 for every shop.
select o.name as shop,
       round(sum(l.debit), 2) as total_debit,
       round(sum(l.credit), 2) as total_credit,
       round(sum(l.debit) - sum(l.credit), 4) as difference,
       (select count(*) from (
          select e2.id from journal_entries e2 join journal_entry_lines l2 on l2.journal_entry_id = e2.id
          where e2.organization_id = o.id group by e2.id
          having abs(sum(l2.debit) - sum(l2.credit)) > 0.001) u) as unbalanced_entries,
       (select count(*) from journal_entries e3
          where e3.organization_id = o.id
            and ((e3.reference_type = 'sales_invoice'
                  and coalesce((select tax from sales_invoices where id = e3.reference_id), 0) > 0
                  and not exists (select 1 from journal_entry_lines l3 join chart_of_accounts a3 on a3.id = l3.account_id
                                  where l3.journal_entry_id = e3.id and a3.code = '2100'))
              or (e3.reference_type = 'purchase_invoice'
                  and coalesce((select tax from purchase_invoices where id = e3.reference_id), 0) > 0
                  and not exists (select 1 from journal_entry_lines l3 join chart_of_accounts a3 on a3.id = l3.account_id
                                  where l3.journal_entry_id = e3.id and a3.code = '1300')))) as gst_problems
from organizations o
join journal_entries e on e.organization_id = o.id
join journal_entry_lines l on l.journal_entry_id = e.id
group by o.id, o.name
order by o.name;
