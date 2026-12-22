-- =====================================================================
-- CycleFlow: Tally export reads older bills correctly
-- (22 Dec 2026)
--
-- Bills made before GST-inclusive pricing (GST added on top of the price) were
-- read as if the price already included GST, so the Tally export took the GST
-- out a second time, found the bill did not add up, and left it out
-- (for example INV-202612-00018 and -00019, "difference 2070.00").
-- Only the Tally export changes. Bills, books and the GST report do not.
-- Run AFTER 2026-12-17-purchase-returns.sql. Safe to run more than once.
-- =====================================================================

begin;

CREATE OR REPLACE FUNCTION public.get_tally_export(p_organization_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tz text; v_org jsonb;
  v_sales jsonb; v_returns jsonb; v_receipts jsonb; v_writeoffs jsonb;
  v_purchases jsonb; v_payments jsonb; v_expenses jsonb; v_parties jsonb; v_debitnotes jsonb;
  v_used uuid[];
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can export to Tally';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'invalid_request: choose a start and an end date';
  end if;
  if p_to - p_from > 400 then
    raise exception 'invalid_request: choose a period of at most one year';
  end if;

  v_tz := public._org_tz(p_organization_id);
  select jsonb_build_object('name', name, 'state', state, 'gstin', gst_number) into v_org
  from organizations where id = p_organization_id;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_sales from (
    select s.id, s.invoice_number as number, (s.created_at at time zone v_tz)::date as date,
      s.customer_id as party_id, coalesce(s.is_inter_state, false) as inter_state,
      s.total, coalesce(s.round_off, 0) as round_off,
      greatest(least(s.amount_paid - coalesce((select sum(pp.amount) from sales_payments pp where pp.invoice_id = s.id), 0), s.total), 0) as paid,
      s.payment_method as method,
      coalesce((select jsonb_agg(jsonb_build_object('rate', b.rate, 'taxable', b.taxable, 'tax', b.tax) order by b.rate) from (
        select coalesce(i.tax_rate, 0) as rate,
               sum(coalesce(i.taxable_amount,
                   case when i.price_mode = 'inclusive'
                        -- price already includes GST: take the GST out
                        then i.total - coalesce(i.discount_amount, 0) - coalesce(i.tax_amount, 0)
                        -- older bills, GST added on top: the line amount is before GST (less its share of the bill discount)
                        else i.total * case when s.subtotal > 0 then (s.subtotal - coalesce(s.discount, 0)) / s.subtotal else 1 end
                   end)) as taxable,
               sum(coalesce(i.tax_amount, 0)) as tax
        from sales_invoice_items i where i.invoice_id = s.id group by coalesce(i.tax_rate, 0)) b), '[]'::jsonb) as lines
    from sales_invoices s
    where s.organization_id = p_organization_id and s.type = 'invoice'
      and (s.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_returns from (
    select c.id, c.credit_note_number as number, (c.created_at at time zone v_tz)::date as date,
      c.customer_id as party_id, s.invoice_number as invoice_number,
      coalesce(s.is_inter_state, false) as inter_state,
      c.total, coalesce(c.tax_amount, 0) as tax, coalesce(c.cash_refunded, 0) as cash
    from credit_notes c join sales_invoices s on s.id = c.sales_invoice_id
    where c.organization_id = p_organization_id
      and (c.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_receipts from (
    select p.id, (p.created_at at time zone v_tz)::date as date, s.customer_id as party_id,
      s.invoice_number, p.amount, p.payment_method as method
    from sales_payments p join sales_invoices s on s.id = p.invoice_id
    where p.organization_id = p_organization_id
      and (p.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_writeoffs from (
    select e.id, (e.created_at at time zone v_tz)::date as date, s.customer_id as party_id,
      s.invoice_number, coalesce(s.is_inter_state, false) as inter_state,
      coalesce((select sum(l.credit) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
                where l.journal_entry_id = e.id and a.code = '1100'), 0) as amount,
      coalesce((select sum(l.debit) from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id
                where l.journal_entry_id = e.id and a.code = '2100'), 0) as gst
    from journal_entries e join sales_invoices s on s.id = e.reference_id
    where e.organization_id = p_organization_id and e.reference_type = 'sales_invoice_writeoff'
      and (e.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_purchases from (
    select p.id, p.invoice_number as number,
      coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) as date,
      nullif(trim(p.supplier_invoice_number), '') as reference, p.supplier_id as party_id,
      coalesce(p.is_inter_state, false) as inter_state, p.total, coalesce(p.round_off, 0) as round_off,
      greatest(least(p.amount_paid - coalesce((select sum(pp.amount) from purchase_payments pp where pp.invoice_id = p.id), 0), p.total), 0) as paid,
      p.payment_method as method,
      coalesce((select jsonb_agg(jsonb_build_object('rate', b.rate, 'taxable', b.taxable, 'tax', b.tax) order by b.rate) from (
        select coalesce(i.tax_rate, 0) as rate,
               case when p.subtotal > 0 then round(sum(i.total) * (p.subtotal - coalesce(p.discount, 0)) / p.subtotal, 2) else 0 end as taxable,
               sum(coalesce(i.tax_amount, 0)) as tax
        from purchase_invoice_items i where i.purchase_invoice_id = p.id group by coalesce(i.tax_rate, 0)) b), '[]'::jsonb) as lines
    from purchase_invoices p
    where p.organization_id = p_organization_id
      and coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.number), '[]'::jsonb) into v_debitnotes from (
    select d.id, d.debit_note_number as number, (d.created_at at time zone v_tz)::date as date,
      d.supplier_id as party_id, p.invoice_number as purchase_number,
      coalesce(p.is_inter_state, false) as inter_state,
      d.total, coalesce(d.tax_amount, 0) as tax, coalesce(d.cash_refund, 0) as cash
    from debit_notes d join purchase_invoices p on p.id = d.purchase_invoice_id
    where d.organization_id = p_organization_id
      and (d.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.invoice_number, x.id), '[]'::jsonb) into v_payments from (
    select p.id, (p.created_at at time zone v_tz)::date as date, pi.supplier_id as party_id,
      pi.invoice_number, p.amount, p.payment_method as method
    from purchase_payments p join purchase_invoices pi on pi.id = p.invoice_id
    where p.organization_id = p_organization_id
      and (p.created_at at time zone v_tz)::date between p_from and p_to
  ) x;

  select coalesce(jsonb_agg(x order by x.date, x.id), '[]'::jsonb) into v_expenses from (
    select e.id, e.expense_date::date as date, coalesce(ec.name, 'Uncategorized') as category, e.amount
    from expenses e left join expense_categories ec on ec.id = e.category_id
    where e.organization_id = p_organization_id and e.expense_date::date between p_from and p_to
  ) x;

  select coalesce(array_agg(distinct u.pid), '{}'::uuid[]) into v_used from (
    select (e->>'party_id')::uuid as pid
    from jsonb_array_elements(v_sales || v_returns || v_receipts || v_writeoffs || v_purchases || v_payments || v_debitnotes) e
    where e->>'party_id' is not null) u;

  -- rank keeps ledger names stable between exports when two parties share a name
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'name', r.name, 'state', r.state, 'gstin', r.gstin, 'rank', r.rank)
                            order by r.kind, r.name, r.id), '[]'::jsonb) into v_parties
  from (
    select a.*, row_number() over (partition by lower(btrim(a.name)) order by (a.kind = 'supplier'), a.id) as rank
    from (
      select id, 'customer'::text as kind, name, state, nullif(trim(gst), '') as gstin
      from customers where organization_id = p_organization_id
      union all
      select id, 'supplier'::text, name, state, nullif(trim(gst), '')
      from suppliers where organization_id = p_organization_id
    ) a
  ) r
  where r.id = any (v_used);

  return jsonb_build_object(
    'org', v_org, 'from', p_from, 'to', p_to,
    'sales', v_sales, 'returns', v_returns, 'receipts', v_receipts, 'writeoffs', v_writeoffs,
    'purchases', v_purchases, 'payments', v_payments, 'debitnotes', v_debitnotes, 'expenses', v_expenses, 'parties', v_parties
  );
end;
$function$;

grant execute on function public.get_tally_export(uuid, date, date) to authenticated;

commit;

-- Check: shows the export function once
select proname as updated_function from pg_proc where proname = 'get_tally_export';
