-- CycleFlow: faster lookups (29 Dec 2026). Run after 2026-12-28-cash-count.sql. Safe to run again.
--
-- Adds indexes, like the index at the back of a book, so the database finds a shop's bills, items and
-- entries directly instead of reading the whole table. It changes no data, no rules and no amounts.
-- An index that already exists (under any name) is not made twice.
do $speed$
declare r record; v_name text;
begin
  for r in select * from (values
    ('org_members', 'user_id'),
    ('sales_invoices', 'organization_id, type, created_at'), ('sales_invoices', 'customer_id'),
    ('sales_invoice_items', 'invoice_id'), ('sales_invoice_items', 'product_id'),
    ('sales_payments', 'invoice_id'), ('sales_payments', 'organization_id, created_at'),
    ('credit_notes', 'organization_id, created_at'), ('credit_notes', 'sales_invoice_id'), ('credit_note_items', 'credit_note_id'),
    ('purchase_invoices', 'organization_id, created_at'), ('purchase_invoices', 'supplier_id'), ('purchase_invoices', 'purchase_order_id'),
    ('purchase_invoice_items', 'purchase_invoice_id'), ('purchase_invoice_items', 'product_id'), ('purchase_payments', 'invoice_id'),
    ('purchase_invoice_attachments', 'purchase_invoice_id'),
    ('purchase_orders', 'organization_id, created_at'), ('purchase_order_items', 'purchase_order_id'),
    ('debit_notes', 'purchase_invoice_id'), ('debit_note_items', 'debit_note_id'),
    ('journal_entries', 'organization_id, entry_date'), ('journal_entries', 'reference_id'),
    ('journal_entry_lines', 'journal_entry_id'), ('journal_entry_lines', 'account_id'),
    ('expenses', 'organization_id, expense_date'),
    ('customers', 'organization_id, name'), ('suppliers', 'organization_id, name'), ('products', 'organization_id, name'),
    ('employees', 'organization_id'), ('warehouses', 'organization_id'), ('warehouse_stock', 'organization_id'), ('warehouse_stock', 'warehouse_id'),
    ('stock_ledger', 'organization_id, created_at'), ('stock_ledger', 'product_id'),
    ('repair_tickets', 'organization_id, created_at'), ('repair_tickets', 'customer_id'), ('repair_parts', 'repair_id'), ('repair_status_logs', 'repair_id'),
    ('customer_communications', 'customer_id'), ('leads', 'organization_id'), ('price_change_log', 'product_id')
  ) as x(tbl, cols) loop
    -- already there? (same first columns, for the whole table)
    continue when exists (
      select 1 from pg_index i
      where i.indrelid = ('public.' || r.tbl)::regclass and i.indisvalid and i.indpred is null
        and (select string_agg(a.attname, ', ' order by k.n) from unnest(i.indkey::int[]) with ordinality k(att, n)
               join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.att
             where k.n <= array_length(string_to_array(r.cols, ', '), 1)) = r.cols);
    v_name := left('speed_' || r.tbl || '_' || replace(r.cols, ', ', '_'), 63);
    execute format('create index if not exists %I on public.%I (%s)', v_name, r.tbl, r.cols);
  end loop;
end
$speed$;

analyze public.org_members, public.sales_invoices, public.sales_invoice_items, public.journal_entries, public.journal_entry_lines, public.products, public.customers, public.stock_ledger;

-- Check: slow_links = 0
select count(*) as slow_links from (values ('sales_invoice_items', 'invoice_id'), ('journal_entry_lines', 'journal_entry_id'), ('org_members', 'user_id'), ('sales_payments', 'invoice_id'), ('purchase_invoice_items', 'purchase_invoice_id')) x(tbl, col)
where not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
  where i.indrelid = ('public.' || x.tbl)::regclass and i.indpred is null and a.attname = x.col);
