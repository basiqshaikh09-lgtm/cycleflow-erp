-- =====================================================================
-- CycleFlow: OPTIONAL - move OLD UPI / card / bank-transfer money from Cash to Bank
-- (23 Dec 2026). Run only AFTER 2026-12-23-cash-and-bank.sql.
--
-- Before 23 Dec every payment was booked to Cash (1000). This finds each old
-- sale, customer payment, purchase, supplier payment and expense that was NOT
-- paid in cash, and ADDS two lines to its original entry (same date):
-- out of Cash, into Bank, for exactly that amount. The original lines are not
-- changed, and each corrected entry is marked "(corrected 23 Dec 2026 ...)".
-- If you had already ticked the old line in Bank Reconciliation, the new Bank
-- line comes ticked too.
-- Only accounting entries change: bills, stock, GST, P&L and Tally are not affected.
-- Safe to run more than once: an entry that already has a Bank line is skipped.
-- =====================================================================

begin;

do $fix$
declare
  r record; v_cash uuid; v_bank uuid; n int := 0;
begin
  for r in
    with src as (
      select e.id, e.organization_id,
        case e.reference_type
          when 'sales_invoice'    then (select payment_method from sales_invoices where id = e.reference_id)
          when 'purchase_invoice' then (select payment_method from purchase_invoices where id = e.reference_id)
          when 'expense'          then (select payment_method from expenses where id = e.reference_id)
          when 'sales_payment'    then (select payment_method from sales_payments
                                        where e.dedupe_key like 'salepay:%' and id::text = substr(e.dedupe_key, 9))
          when 'purchase_payment' then (select payment_method from purchase_payments
                                        where e.dedupe_key like 'purchasepay:%' and id::text = substr(e.dedupe_key, 13))
        end as method
      from journal_entries e
      where e.reference_type in ('sales_invoice', 'purchase_invoice', 'expense', 'sales_payment', 'purchase_payment')
        and not exists (select 1 from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
                        where l.journal_entry_id = e.id and a.code = '1010')
    )
    select s.id, s.organization_id, s.method,
      (select coalesce(sum(l.debit - l.credit), 0) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
        where l.journal_entry_id = s.id and a.code = '1000') as cash_net,
      (select coalesce(bool_or(l.reconciled), false) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
        where l.journal_entry_id = s.id and a.code = '1000') as ticked
    from src s
    where s.method is not null and public._money_account(s.method) = '1010'
  loop
    continue when abs(r.cash_net) < 0.005;
    v_cash := public._ensure_account(r.organization_id, '1000');
    v_bank := public._ensure_account(r.organization_id, '1010');
    if r.cash_net > 0 then   -- money came in: move it from Cash to Bank
      insert into journal_entry_lines (journal_entry_id, account_id, debit, credit, reconciled) values
        (r.id, v_cash, 0, r.cash_net, false),
        (r.id, v_bank, r.cash_net, 0, r.ticked);
    else                      -- money went out: it left Bank, not Cash
      insert into journal_entry_lines (journal_entry_id, account_id, debit, credit, reconciled) values
        (r.id, v_cash, -r.cash_net, 0, false),
        (r.id, v_bank, 0, -r.cash_net, r.ticked);
    end if;
    update journal_entries
      set description = coalesce(description, '') || ' (corrected 23 Dec 2026: ' || r.method || ' moved from Cash to Bank)'
      where id = r.id;
    n := n + 1;
  end loop;
  raise notice 'moved % old entries from Cash to Bank', n;
end
$fix$;

commit;

-- Check: Cash and Bank balance for each shop, and whether the books still balance (difference = 0)
select o.name as shop,
  round(coalesce(sum(l.debit - l.credit) filter (where a.code = '1000'), 0), 2) as cash_balance,
  round(coalesce(sum(l.debit - l.credit) filter (where a.code = '1010'), 0), 2) as bank_balance,
  round(sum(l.debit) - sum(l.credit), 2) as difference
from organizations o
join journal_entries e on e.organization_id = o.id
join journal_entry_lines l on l.journal_entry_id = e.id
join chart_of_accounts a on a.id = l.account_id
group by o.name order by o.name;
