-- =====================================================================
-- CycleFlow: REBUILD the database from nothing. DO NOT RUN ON THE LIVE DATABASE.
-- Only for a brand-new, empty Supabase project (for example if the old one is lost,
-- or for a separate test copy). See docs/REBUILD-DATABASE.md for the full steps.
-- This is the design of the live database on 21 Dec 2026 (no shop data, no keys).
-- After it, run the other files listed in that guide, in order.
-- =====================================================================

do $guard$ begin
  if to_regclass('public.organizations') is not null then
    raise exception 'STOP: this database already has CycleFlow tables. This file is only for a brand-new project.';
  end if;
end $guard$;

begin;

grant usage on schema public to authenticated, anon, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

create type member_role as enum ('owner','admin','manager','staff','mechanic','accountant');


create table public.accounting_failures (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  reference_type text not null,
  reference_id uuid not null,
  error_message text not null,
  created_at timestamp with time zone default now() not null,
  resolved boolean default false not null
);

create table public.backup_files (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  file_path text not null,
  file_name text not null,
  size_bytes bigint default 0 not null,
  kind text default 'auto'::text not null,
  note text,
  created_at timestamp with time zone default now() not null
);

create table public.barcode_counters (
  organization_id uuid not null,
  last_value bigint default 0 not null
);

create table public.chart_of_accounts (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  code text not null,
  name text not null,
  type text not null,
  created_at timestamp with time zone default now() not null
);

create table public.coupons (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  code text not null,
  discount_type text default 'flat'::text not null,
  discount_value numeric not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null
);

create table public.credit_note_items (
  id uuid default gen_random_uuid() not null,
  credit_note_id uuid not null,
  product_id uuid not null,
  quantity integer not null,
  unit_price numeric not null,
  total numeric not null
);

create table public.credit_notes (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  sales_invoice_id uuid,
  customer_id uuid,
  credit_note_number text not null,
  reason text,
  total numeric default 0 not null,
  created_at timestamp with time zone default now() not null,
  idempotency_key text,
  tax_amount numeric default 0 not null,
  cash_refunded numeric default 0 not null
);

create table public.customer_communications (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  type text default 'note'::text not null,
  message text not null,
  created_at timestamp with time zone default now() not null,
  created_by uuid
);

create table public.customers (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  email text,
  phone text,
  address text,
  gst text,
  credit_limit numeric default 0 not null,
  loyalty_points integer default 0 not null,
  pending_amount numeric default 0 not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  pricing_tier text default 'retail'::text not null,
  membership_tier text default 'silver'::text not null,
  state text
);

create table public.employees (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  department text,
  designation text,
  status text default 'active'::text not null,
  created_at timestamp with time zone default now() not null
);

create table public.expense_categories (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null
);

create table public.expenses (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  category_id uuid,
  amount numeric not null,
  description text,
  expense_date date default CURRENT_DATE not null,
  payment_method text,
  created_at timestamp with time zone default now() not null,
  created_by uuid
);

create table public.feedback (
  id uuid default gen_random_uuid() not null,
  organization_id uuid,
  user_id uuid,
  type text default 'bug'::text not null,
  message text not null,
  page_url text,
  created_at timestamp with time zone default now() not null
);

create table public.invoice_counters (
  organization_id uuid not null,
  counter_type text not null,
  next_value bigint default 1 not null
);

create table public.journal_entries (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  entry_date date default CURRENT_DATE not null,
  description text,
  reference_type text,
  reference_id uuid,
  created_at timestamp with time zone default now() not null,
  dedupe_key text,
  created_by uuid
);

create table public.journal_entry_lines (
  id uuid default gen_random_uuid() not null,
  journal_entry_id uuid not null,
  account_id uuid not null,
  debit numeric default 0 not null,
  credit numeric default 0 not null,
  reconciled boolean default false not null
);

create table public.leads (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  phone text,
  email text,
  source text,
  status text default 'new'::text not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  created_by uuid
);

create table public.org_members (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  user_id uuid not null,
  role member_role default 'staff'::member_role not null,
  created_at timestamp with time zone default now() not null,
  full_name text,
  email text
);

create table public.organizations (
  id uuid default gen_random_uuid() not null,
  name text default ''::text not null,
  owner_name text default ''::text not null,
  email text default ''::text not null,
  phone text default ''::text not null,
  gst_number text default ''::text,
  address text default ''::text not null,
  city text default ''::text not null,
  state text default ''::text not null,
  pincode text default ''::text not null,
  logo_url text default ''::text,
  currency text default ''::text not null,
  timezone text default ''::text,
  created_at timestamp with time zone default now(),
  owner_id uuid,
  is_active boolean default true,
  last_backup_at timestamp with time zone,
  invoice_footer_text text,
  invoice_prefix text default 'INV'::text not null,
  auto_backup_enabled boolean default true not null
);

create table public.platform_admins (
  user_id uuid not null
);

create table public.price_change_log (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  product_id uuid not null,
  old_price numeric not null,
  new_price numeric not null,
  changed_by uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null
);

create table public.products (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  sku text not null,
  barcode text,
  category text default 'accessory'::text not null,
  brand text,
  purchase_price numeric default 0 not null,
  selling_price numeric default 0 not null,
  mrp numeric,
  stock integer default 0 not null,
  min_stock integer default 0 not null,
  status text default 'active'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  hsn text,
  dealer_price numeric,
  bin_location text,
  gst_rate numeric default 18,
  price_type text default 'inclusive'::text not null
);

create table public.purchase_invoice_attachments (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  purchase_invoice_id uuid not null,
  file_path text not null,
  file_name text not null,
  uploaded_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.purchase_invoice_items (
  id uuid default gen_random_uuid() not null,
  purchase_invoice_id uuid not null,
  product_id uuid not null,
  quantity integer not null,
  unit_cost numeric not null,
  total numeric not null,
  tax_rate numeric,
  tax_amount numeric
);

create table public.purchase_invoices (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  invoice_number text not null,
  supplier_id uuid,
  status text default 'confirmed'::text not null,
  subtotal numeric default 0 not null,
  discount numeric default 0 not null,
  tax numeric default 0 not null,
  total numeric default 0 not null,
  amount_paid numeric default 0 not null,
  amount_due numeric default 0 not null,
  payment_method text,
  notes text,
  created_at timestamp with time zone default now() not null,
  created_by uuid,
  purchase_order_id uuid,
  place_of_supply text,
  is_inter_state boolean default false not null,
  round_off numeric default 0 not null,
  supplier_invoice_number text,
  bill_date date,
  idempotency_key text
);

create table public.purchase_order_items (
  id uuid default gen_random_uuid() not null,
  purchase_order_id uuid not null,
  product_id uuid not null,
  quantity integer not null,
  unit_cost numeric not null,
  received_quantity integer default 0 not null
);

create table public.purchase_orders (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  supplier_id uuid,
  po_number text not null,
  status text default 'draft'::text not null,
  expected_delivery date,
  notes text,
  created_at timestamp with time zone default now() not null,
  created_by uuid
);

create table public.purchase_payments (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  invoice_id uuid not null,
  amount numeric not null,
  payment_method text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.repair_parts (
  id uuid default gen_random_uuid() not null,
  repair_id uuid not null,
  product_id uuid not null,
  quantity integer not null,
  cost numeric not null,
  created_at timestamp with time zone default now() not null
);

create table public.repair_status_logs (
  id uuid default gen_random_uuid() not null,
  repair_id uuid not null,
  status text not null,
  note text,
  created_at timestamp with time zone default now() not null
);

create table public.repair_tickets (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  customer_id uuid not null,
  cycle_details text,
  problem text not null,
  mechanic_id uuid,
  status text default 'received'::text not null,
  estimated_cost numeric,
  actual_cost numeric default 0 not null,
  labor_cost numeric default 0 not null,
  notes text,
  delivery_date date,
  created_at timestamp with time zone default now() not null,
  created_by uuid,
  warranty_days integer default 0,
  tax_percent numeric default 18 not null,
  tax_amount numeric default 0 not null
);

create table public.sales_invoice_items (
  id uuid default gen_random_uuid() not null,
  invoice_id uuid not null,
  product_id uuid not null,
  quantity integer not null,
  unit_price numeric not null,
  total numeric not null,
  tax_rate numeric,
  tax_amount numeric,
  discount_amount numeric default 0 not null,
  taxable_amount numeric,
  price_mode text
);

create table public.sales_invoices (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  invoice_number text not null,
  customer_id uuid,
  status text default 'confirmed'::text not null,
  subtotal numeric default 0 not null,
  discount numeric default 0 not null,
  tax numeric default 0 not null,
  total numeric default 0 not null,
  amount_paid numeric default 0 not null,
  amount_due numeric default 0 not null,
  payment_method text,
  notes text,
  created_at timestamp with time zone default now() not null,
  created_by uuid,
  type text default 'invoice'::text not null,
  converted_to_invoice_id uuid,
  valid_until date,
  idempotency_key text,
  place_of_supply text,
  is_inter_state boolean default false not null,
  round_off numeric default 0 not null,
  written_off numeric default 0 not null,
  taxable_value numeric
);

create table public.sales_payments (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  invoice_id uuid not null,
  amount numeric not null,
  payment_method text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.stock_ledger (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  type text not null,
  quantity integer not null,
  balance_after integer not null,
  reference_type text,
  reference_id uuid,
  notes text,
  created_at timestamp with time zone default now() not null,
  created_by uuid
);

create table public.suppliers (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  contact_person text,
  email text,
  phone text,
  gst text,
  pan text,
  address text,
  bank_account_name text,
  bank_account_number text,
  bank_ifsc text,
  outstanding_amount numeric default 0 not null,
  created_at timestamp with time zone default now() not null,
  state text
);

create table public.terms_acceptances (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  accepted_at timestamp with time zone default now() not null
);

create table public.warehouse_stock (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  quantity integer default 0 not null,
  updated_at timestamp with time zone default now() not null
);

create table public.warehouses (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  address text,
  is_default boolean default false not null,
  created_at timestamp with time zone default now() not null
);

alter table public.accounting_failures add constraint accounting_failures_pkey PRIMARY KEY (id);

alter table public.backup_files add constraint backup_files_pkey PRIMARY KEY (id);

alter table public.barcode_counters add constraint barcode_counters_pkey PRIMARY KEY (organization_id);

alter table public.chart_of_accounts add constraint chart_of_accounts_pkey PRIMARY KEY (id);

alter table public.coupons add constraint coupons_pkey PRIMARY KEY (id);

alter table public.credit_note_items add constraint credit_note_items_pkey PRIMARY KEY (id);

alter table public.credit_notes add constraint credit_notes_pkey PRIMARY KEY (id);

alter table public.customer_communications add constraint customer_communications_pkey PRIMARY KEY (id);

alter table public.customers add constraint customers_pkey PRIMARY KEY (id);

alter table public.employees add constraint employees_pkey PRIMARY KEY (id);

alter table public.expense_categories add constraint expense_categories_pkey PRIMARY KEY (id);

alter table public.expenses add constraint expenses_pkey PRIMARY KEY (id);

alter table public.feedback add constraint feedback_pkey PRIMARY KEY (id);

alter table public.invoice_counters add constraint invoice_counters_pkey PRIMARY KEY (organization_id, counter_type);

alter table public.journal_entries add constraint journal_entries_pkey PRIMARY KEY (id);

alter table public.journal_entry_lines add constraint journal_entry_lines_pkey PRIMARY KEY (id);

alter table public.leads add constraint leads_pkey PRIMARY KEY (id);

alter table public.org_members add constraint org_members_pkey PRIMARY KEY (id);

alter table public.organizations add constraint organizations_pkey PRIMARY KEY (id);

alter table public.platform_admins add constraint platform_admins_pkey PRIMARY KEY (user_id);

alter table public.price_change_log add constraint price_change_log_pkey PRIMARY KEY (id);

alter table public.products add constraint products_pkey PRIMARY KEY (id);

alter table public.purchase_invoice_attachments add constraint purchase_invoice_attachments_pkey PRIMARY KEY (id);

alter table public.purchase_invoice_items add constraint purchase_invoice_items_pkey PRIMARY KEY (id);

alter table public.purchase_invoices add constraint purchase_invoices_pkey PRIMARY KEY (id);

alter table public.purchase_order_items add constraint purchase_order_items_pkey PRIMARY KEY (id);

alter table public.purchase_orders add constraint purchase_orders_pkey PRIMARY KEY (id);

alter table public.purchase_payments add constraint purchase_payments_pkey PRIMARY KEY (id);

alter table public.repair_parts add constraint repair_parts_pkey PRIMARY KEY (id);

alter table public.repair_status_logs add constraint repair_status_logs_pkey PRIMARY KEY (id);

alter table public.repair_tickets add constraint repair_tickets_pkey PRIMARY KEY (id);

alter table public.sales_invoice_items add constraint sales_invoice_items_pkey PRIMARY KEY (id);

alter table public.sales_invoices add constraint sales_invoices_pkey PRIMARY KEY (id);

alter table public.sales_payments add constraint sales_payments_pkey PRIMARY KEY (id);

alter table public.stock_ledger add constraint stock_ledger_pkey PRIMARY KEY (id);

alter table public.suppliers add constraint suppliers_pkey PRIMARY KEY (id);

alter table public.terms_acceptances add constraint terms_acceptances_pkey PRIMARY KEY (id);

alter table public.warehouse_stock add constraint warehouse_stock_pkey PRIMARY KEY (id);

alter table public.warehouses add constraint warehouses_pkey PRIMARY KEY (id);

alter table public.chart_of_accounts add constraint chart_of_accounts_organization_id_code_key UNIQUE (organization_id, code);

alter table public.coupons add constraint coupons_organization_id_code_key UNIQUE (organization_id, code);

alter table public.credit_notes add constraint credit_notes_organization_id_credit_note_number_key UNIQUE (organization_id, credit_note_number);

alter table public.expense_categories add constraint expense_categories_organization_id_name_key UNIQUE (organization_id, name);

alter table public.org_members add constraint org_members_organization_id_user_id_key UNIQUE (organization_id, user_id);

alter table public.products add constraint products_organization_id_sku_key UNIQUE (organization_id, sku);

alter table public.purchase_invoices add constraint purchase_invoices_organization_id_invoice_number_key UNIQUE (organization_id, invoice_number);

alter table public.purchase_orders add constraint purchase_orders_organization_id_po_number_key UNIQUE (organization_id, po_number);

alter table public.sales_invoices add constraint sales_invoices_organization_id_invoice_number_key UNIQUE (organization_id, invoice_number);

alter table public.warehouse_stock add constraint warehouse_stock_product_id_warehouse_id_key UNIQUE (product_id, warehouse_id);

alter table public.products add constraint products_price_type_check CHECK ((price_type = ANY (ARRAY['exclusive'::text, 'inclusive'::text])));

alter table public.purchase_orders add constraint purchase_orders_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'partially_received'::text, 'received'::text, 'billed'::text, 'cancelled'::text]))) NOT VALID;

alter table public.accounting_failures add constraint accounting_failures_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.backup_files add constraint backup_files_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.barcode_counters add constraint barcode_counters_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.chart_of_accounts add constraint chart_of_accounts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.coupons add constraint coupons_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.credit_note_items add constraint credit_note_items_credit_note_id_fkey FOREIGN KEY (credit_note_id) REFERENCES credit_notes(id) ON DELETE CASCADE;

alter table public.credit_note_items add constraint credit_note_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);

alter table public.credit_notes add constraint credit_notes_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id);

alter table public.credit_notes add constraint credit_notes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.credit_notes add constraint credit_notes_sales_invoice_id_fkey FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices(id);

alter table public.customer_communications add constraint customer_communications_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.customer_communications add constraint customer_communications_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE;

alter table public.customer_communications add constraint customer_communications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.customers add constraint customers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.employees add constraint employees_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.expense_categories add constraint expense_categories_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.expenses add constraint expenses_category_id_fkey FOREIGN KEY (category_id) REFERENCES expense_categories(id);

alter table public.expenses add constraint expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.expenses add constraint expenses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.feedback add constraint feedback_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.feedback add constraint feedback_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

alter table public.invoice_counters add constraint invoice_counters_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.journal_entries add constraint journal_entries_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.journal_entry_lines add constraint journal_entry_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES chart_of_accounts(id);

alter table public.journal_entry_lines add constraint journal_entry_lines_journal_entry_id_fkey FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE;

alter table public.leads add constraint leads_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.leads add constraint leads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.org_members add constraint org_members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.org_members add constraint org_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.platform_admins add constraint platform_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.price_change_log add constraint price_change_log_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.price_change_log add constraint price_change_log_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

alter table public.products add constraint products_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.purchase_invoice_attachments add constraint purchase_invoice_attachments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.purchase_invoice_attachments add constraint purchase_invoice_attachments_purchase_invoice_id_fkey FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id) ON DELETE CASCADE;

alter table public.purchase_invoice_attachments add constraint purchase_invoice_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

alter table public.purchase_invoice_items add constraint purchase_invoice_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);

alter table public.purchase_invoice_items add constraint purchase_invoice_items_purchase_invoice_id_fkey FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id) ON DELETE CASCADE;

alter table public.purchase_invoices add constraint purchase_invoices_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.purchase_invoices add constraint purchase_invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.purchase_invoices add constraint purchase_invoices_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id);

alter table public.purchase_invoices add constraint purchase_invoices_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id);

alter table public.purchase_order_items add constraint purchase_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);

alter table public.purchase_order_items add constraint purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE;

alter table public.purchase_orders add constraint purchase_orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.purchase_orders add constraint purchase_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.purchase_orders add constraint purchase_orders_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id);

alter table public.purchase_payments add constraint purchase_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.purchase_payments add constraint purchase_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES purchase_invoices(id) ON DELETE CASCADE;

alter table public.purchase_payments add constraint purchase_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.repair_parts add constraint repair_parts_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);

alter table public.repair_parts add constraint repair_parts_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES repair_tickets(id) ON DELETE CASCADE;

alter table public.repair_status_logs add constraint repair_status_logs_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES repair_tickets(id) ON DELETE CASCADE;

alter table public.repair_tickets add constraint repair_tickets_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.repair_tickets add constraint repair_tickets_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id);

alter table public.repair_tickets add constraint repair_tickets_mechanic_id_fkey FOREIGN KEY (mechanic_id) REFERENCES employees(id);

alter table public.repair_tickets add constraint repair_tickets_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.sales_invoice_items add constraint sales_invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE;

alter table public.sales_invoice_items add constraint sales_invoice_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);

alter table public.sales_invoices add constraint sales_invoices_converted_to_invoice_id_fkey FOREIGN KEY (converted_to_invoice_id) REFERENCES sales_invoices(id);

alter table public.sales_invoices add constraint sales_invoices_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.sales_invoices add constraint sales_invoices_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id);

alter table public.sales_invoices add constraint sales_invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.sales_payments add constraint sales_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.sales_payments add constraint sales_payments_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE;

alter table public.sales_payments add constraint sales_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.stock_ledger add constraint stock_ledger_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);

alter table public.stock_ledger add constraint stock_ledger_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.stock_ledger add constraint stock_ledger_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

alter table public.stock_ledger add constraint stock_ledger_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE;

alter table public.suppliers add constraint suppliers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.terms_acceptances add constraint terms_acceptances_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.warehouse_stock add constraint warehouse_stock_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

alter table public.warehouse_stock add constraint warehouse_stock_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;

alter table public.warehouse_stock add constraint warehouse_stock_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE;

alter table public.warehouses add constraint warehouses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_chart_org_code ON public.chart_of_accounts USING btree (organization_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_notes_idempotency ON public.credit_notes USING btree (organization_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_entries_dedupe ON public.journal_entries USING btree (organization_id, dedupe_key) WHERE (dedupe_key IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_org_sku_unique ON public.products USING btree (organization_id, sku);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_invoices_idempotency ON public.purchase_invoices USING btree (organization_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_invoices_number ON public.purchase_invoices USING btree (organization_id, invoice_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_invoices_supplier_bill ON public.purchase_invoices USING btree (organization_id, supplier_id, supplier_invoice_number) WHERE ((supplier_invoice_number IS NOT NULL) AND (supplier_id IS NOT NULL));

CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_orders_number ON public.purchase_orders USING btree (organization_id, po_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_invoices_idempotency ON public.sales_invoices USING btree (organization_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_invoices_number ON public.sales_invoices USING btree (organization_id, invoice_number);

CREATE UNIQUE INDEX IF NOT EXISTS products_shop_barcode_uq ON public.products USING btree (organization_id, barcode) WHERE (barcode ~ '^2[0-9]{12}$'::text);

-- INVOKER
CREATE OR REPLACE FUNCTION public._ean13_check(p_body text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare i int; s int := 0;
begin
  if p_body !~ '^[0-9]{12}$' then
    raise exception 'ean13_body_must_be_12_digits';
  end if;
  for i in 1..12 loop
    s := s + substr(p_body, i, 1)::int * case when i % 2 = 1 then 1 else 3 end;
  end loop;
  return ((10 - s % 10) % 10)::text;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._ensure_account(p_org uuid, p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid; v_name text; v_type text;
begin
  select id into v_id from chart_of_accounts
  where organization_id = p_org and code = p_code order by id limit 1;
  if v_id is not null then return v_id; end if;

  select t.name, t.type into v_name, v_type from (values
    ('1000', 'Cash', 'asset'),
    ('1100', 'Accounts Receivable', 'asset'),
    ('1200', 'Inventory', 'asset'),
    ('1300', 'GST Input Credit', 'asset'),
    ('2000', 'Accounts Payable', 'liability'),
    ('2100', 'GST Payable', 'liability'),
    ('3000', 'Owner''s Equity', 'equity'),
    ('4000', 'Sales Revenue', 'revenue'),
    ('5000', 'Cost of Goods Sold', 'expense'),
    ('5100', 'Operating Expenses', 'expense')
  ) as t(code, name, type) where t.code = p_code;

  if v_name is null then raise exception 'invalid_account: unknown account code %', p_code; end if;

  insert into chart_of_accounts (organization_id, code, name, type)
  values (p_org, p_code, v_name, v_type)
  on conflict do nothing;

  select id into v_id from chart_of_accounts
  where organization_id = p_org and code = p_code order by id limit 1;
  return v_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._next_product_barcode(p_org uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v bigint; v_body text; v_code text;
begin
  loop
    insert into barcode_counters (organization_id, last_value) values (p_org, 1)
    on conflict (organization_id) do update set last_value = barcode_counters.last_value + 1
    returning last_value into v;
    if v > 99999999999 then raise exception 'barcode_range_exhausted'; end if;
    v_body := '2' || lpad(v::text, 11, '0');
    v_code := v_body || public._ean13_check(v_body);
    -- skip a number somebody typed in by hand
    exit when not exists (select 1 from products where organization_id = p_org and barcode = v_code);
  end loop;
  return v_code;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._org_tz(p_org uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tz text;
begin
  select nullif(trim(timezone), '') into v_tz from organizations where id = p_org;
  if v_tz is null then return 'Asia/Kolkata'; end if;
  begin
    perform now() at time zone v_tz;
  exception when others then
    return 'Asia/Kolkata';
  end;
  return v_tz;
end;
$function$
;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._post_journal(p_org uuid, p_description text, p_reference_type text, p_reference_id uuid, p_lines jsonb, p_dedupe_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_entry uuid; v_existing uuid; v_line jsonb; v_debit numeric := 0; v_credit numeric := 0;
begin
  if p_dedupe_key is not null then
    select id into v_existing from journal_entries
    where organization_id = p_org and dedupe_key = p_dedupe_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    if coalesce((v_line->>'debit')::numeric, 0) < 0 or coalesce((v_line->>'credit')::numeric, 0) < 0 then
      raise exception 'invalid_amount: accounting amounts cannot be negative';
    end if;
    v_debit := v_debit + coalesce((v_line->>'debit')::numeric, 0);
    v_credit := v_credit + coalesce((v_line->>'credit')::numeric, 0);
  end loop;

  if abs(v_debit - v_credit) > 0.01 then
    raise exception 'unbalanced_entry: debits and credits do not match';
  end if;

  insert into journal_entries (organization_id, description, reference_type, reference_id, dedupe_key, created_by)
  values (p_org, p_description, p_reference_type, p_reference_id, p_dedupe_key, auth.uid())
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    if coalesce((v_line->>'debit')::numeric, 0) = 0 and coalesce((v_line->>'credit')::numeric, 0) = 0 then
      continue;
    end if;
    insert into journal_entry_lines (journal_entry_id, account_id, debit, credit)
    values (
      v_entry,
      public._ensure_account(p_org, v_line->>'account_code'),
      coalesce((v_line->>'debit')::numeric, 0),
      coalesce((v_line->>'credit')::numeric, 0)
    );
  end loop;

  return v_entry;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._post_purchase_journal(p_invoice_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare inv purchase_invoices%rowtype; v_tax numeric; v_paid numeric;
begin
  select * into inv from purchase_invoices where id = p_invoice_id;
  if not found then raise exception 'not_found: purchase bill not found'; end if;

  v_tax := least(greatest(coalesce(inv.tax, 0), 0), inv.total);
  -- only what was paid when the bill was entered; later payments post their own entries
  v_paid := least(greatest(inv.amount_paid - coalesce((select sum(amount) from purchase_payments where invoice_id = inv.id), 0), 0), inv.total);

  return public._post_journal(
    inv.organization_id, 'Purchase invoice', 'purchase_invoice', inv.id,
    jsonb_build_array(
      jsonb_build_object('account_code', '1200', 'debit', inv.total - v_tax),
      jsonb_build_object('account_code', '1300', 'debit', v_tax),
      jsonb_build_object('account_code', '1000', 'credit', v_paid),
      jsonb_build_object('account_code', '2000', 'credit', inv.total - v_paid)
    ),
    'purchase:' || inv.id::text
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._post_sale_journal(p_invoice_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare inv sales_invoices%rowtype; v_tax numeric; v_cost numeric; v_paid numeric;
begin
  select * into inv from sales_invoices where id = p_invoice_id;
  if not found then raise exception 'not_found: invoice not found'; end if;

  v_tax := least(greatest(coalesce(inv.tax, 0), 0), inv.total);
  -- only what was paid when the bill was made; later payments post their own entries
  v_paid := least(greatest(inv.amount_paid - coalesce((select sum(amount) from sales_payments where invoice_id = inv.id), 0), 0), inv.total);
  select coalesce(sum(i.quantity * coalesce(p.purchase_price, 0)), 0) into v_cost
  from sales_invoice_items i left join products p on p.id = i.product_id
  where i.invoice_id = p_invoice_id;

  return public._post_journal(
    inv.organization_id, 'Sale invoice', 'sales_invoice', inv.id,
    jsonb_build_array(
      jsonb_build_object('account_code', '1000', 'debit', v_paid),
      jsonb_build_object('account_code', '1100', 'debit', inv.total - v_paid),
      jsonb_build_object('account_code', '4000', 'credit', inv.total - v_tax),
      jsonb_build_object('account_code', '2100', 'credit', v_tax),
      jsonb_build_object('account_code', '5000', 'debit', v_cost),
      jsonb_build_object('account_code', '1200', 'credit', v_cost)
    ),
    'sale:' || inv.id::text
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public._products_barcode_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.barcode := nullif(btrim(coalesce(new.barcode, '')), '');
  if tg_op = 'INSERT' then
    if new.barcode is null and new.organization_id is not null then
      new.barcode := public._next_product_barcode(new.organization_id);
    end if;
  elsif new.barcode is null then
    new.barcode := old.barcode;
  end if;
  return new;
end;
$function$
;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.add_repair_part(p_organization_id uuid, p_repair_id uuid, p_product_id uuid, p_quantity integer, p_cost numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_warehouse_id uuid;
  v_actual_cost numeric;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
  ) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  if p_quantity <= 0 then
    raise exception 'invalid_quantity: quantity must be positive';
  end if;

  insert into repair_parts (repair_id, product_id, quantity, cost)
  values (p_repair_id, p_product_id, p_quantity, p_cost);

  select id into v_warehouse_id from warehouses
  where organization_id = p_organization_id and is_default = true limit 1;

  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default)
    values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  perform public.adjust_stock(
    p_organization_id, p_product_id, v_warehouse_id,
    -p_quantity, 'repair', 'repair_ticket', p_repair_id, null
  );

  select actual_cost into v_actual_cost from repair_tickets where id = p_repair_id;
  update repair_tickets set actual_cost = coalesce(v_actual_cost, 0) + (p_quantity * p_cost)
  where id = p_repair_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.adjust_stock(p_organization_id uuid, p_product_id uuid, p_warehouse_id uuid, p_delta integer, p_type text, p_reference_type text DEFAULT NULL::text, p_reference_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_qty int; v_new_warehouse_qty int; v_new_total int;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if p_delta > 0 and exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid() and role = 'mechanic'
  ) then
    raise exception 'not_authorized: your role cannot add stock';
  end if;
  if not exists (select 1 from products where id = p_product_id and organization_id = p_organization_id) then
    raise exception 'not_found: product not found';
  end if;
  if not exists (select 1 from warehouses where id = p_warehouse_id and organization_id = p_organization_id) then
    raise exception 'not_found: warehouse not found';
  end if;

  insert into warehouse_stock (organization_id, product_id, warehouse_id, quantity, updated_at)
  values (p_organization_id, p_product_id, p_warehouse_id, 0, now())
  on conflict (product_id, warehouse_id) do nothing;

  select quantity into v_current_qty from warehouse_stock
  where product_id = p_product_id and warehouse_id = p_warehouse_id for update;

  v_new_warehouse_qty := v_current_qty + p_delta;
  if v_new_warehouse_qty < 0 then
    raise exception 'insufficient_stock: not enough stock in this warehouse';
  end if;

  update warehouse_stock set quantity = v_new_warehouse_qty, updated_at = now()
  where product_id = p_product_id and warehouse_id = p_warehouse_id;

  select coalesce(sum(quantity), 0) into v_new_total from warehouse_stock where product_id = p_product_id;
  update products set stock = v_new_total where id = p_product_id;

  insert into stock_ledger (
    organization_id, product_id, warehouse_id, type, quantity, balance_after,
    reference_type, reference_id, notes, created_by
  ) values (
    p_organization_id, p_product_id, p_warehouse_id, p_type, p_delta, v_new_total,
    p_reference_type, p_reference_id, p_notes, auth.uid()
  );

  return v_new_total;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.assign_missing_product_barcodes(p_organization_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; n integer := 0;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager')
  ) then
    raise exception 'not_authorized: only owners, admins and managers can create barcodes';
  end if;

  for r in
    select id from products
    where organization_id = p_organization_id and nullif(btrim(coalesce(barcode, '')), '') is null
    order by created_at, id
  loop
    update products set barcode = public._next_product_barcode(p_organization_id) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.complete_purchase(p_organization_id uuid, p_supplier_id uuid, p_items jsonb, p_discount numeric, p_payment_method text, p_amount_paid numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_subtotal numeric := 0; v_total_tax numeric := 0; v_after_discount numeric; v_total numeric;
  v_rounded_total numeric; v_round_off numeric;
  v_amount_due numeric; v_invoice_id uuid; v_invoice_number text; v_warehouse_id uuid;
  v_item jsonb; v_supplier_outstanding numeric;
  v_line_subtotal numeric; v_line_discount_share numeric; v_line_taxable numeric;
  v_line_rate numeric; v_line_tax numeric; v_product_gst_rate numeric;
  v_org_state text; v_supplier_state text; v_is_inter_state boolean; v_place_of_supply text;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  p_discount := round(coalesce(p_discount, 0));
  p_amount_paid := coalesce(p_amount_paid, 0);
  if p_discount < 0 then raise exception 'invalid_discount: discount cannot be negative'; end if;
  if p_amount_paid < 0 then raise exception 'invalid_amount: payment cannot be negative'; end if;

  if p_supplier_id is not null and not exists (
    select 1 from suppliers where id = p_supplier_id and organization_id = p_organization_id
  ) then
    raise exception 'not_found: supplier not found';
  end if;

  select state into v_org_state from organizations where id = p_organization_id;
  if p_supplier_id is not null then
    select state into v_supplier_state from suppliers where id = p_supplier_id;
  end if;
  if v_supplier_state is not null and v_org_state is not null then
    v_is_inter_state := lower(trim(v_supplier_state)) <> lower(trim(v_org_state));
    v_place_of_supply := v_supplier_state;
  else
    v_is_inter_state := false;
    v_place_of_supply := v_org_state;
  end if;

  select coalesce(sum((elem->>'quantity')::int * (elem->>'unit_cost')::numeric), 0)
  into v_subtotal from jsonb_array_elements(p_items) elem;

  if p_discount > v_subtotal then
    raise exception 'invalid_discount: discount is more than the bill amount';
  end if;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  v_invoice_number := public.next_document_number(p_organization_id, 'purchase_invoice', 'PUR');

  insert into purchase_invoices (
    organization_id, invoice_number, supplier_id, subtotal, discount, tax, total,
    amount_paid, amount_due, payment_method, created_by, place_of_supply, is_inter_state, round_off
  ) values (
    p_organization_id, v_invoice_number, p_supplier_id, v_subtotal, p_discount, 0, 0,
    0, 0, p_payment_method, auth.uid(), v_place_of_supply, v_is_inter_state, 0
  )
  returning id into v_invoice_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if (v_item->>'quantity')::int <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;
    if (v_item->>'unit_cost')::numeric < 0 then raise exception 'invalid_price: price cannot be negative'; end if;

    v_line_subtotal := (v_item->>'quantity')::int * (v_item->>'unit_cost')::numeric;
    v_line_discount_share := case when v_subtotal > 0 then p_discount * (v_line_subtotal / v_subtotal) else 0 end;
    v_line_taxable := v_line_subtotal - v_line_discount_share;

    if (v_item->>'gst_rate') is not null then
      v_line_rate := (v_item->>'gst_rate')::numeric;
      if v_line_rate not in (0, 5, 18, 40) then
        raise exception 'invalid_tax_rate: % is not a valid GST rate', v_line_rate;
      end if;
    else
      select gst_rate into v_product_gst_rate from products
      where id = (v_item->>'product_id')::uuid and organization_id = p_organization_id;
      v_line_rate := coalesce(v_product_gst_rate, 18);
    end if;

    v_line_tax := round((v_line_taxable * v_line_rate) / 100);
    v_total_tax := v_total_tax + v_line_tax;

    insert into purchase_invoice_items (purchase_invoice_id, product_id, quantity, unit_cost, total, tax_rate, tax_amount)
    values (v_invoice_id, (v_item->>'product_id')::uuid, (v_item->>'quantity')::int,
      (v_item->>'unit_cost')::numeric, v_line_subtotal, v_line_rate, v_line_tax);

    perform public.adjust_stock(p_organization_id, (v_item->>'product_id')::uuid, v_warehouse_id,
      (v_item->>'quantity')::int, 'purchase', 'purchase_invoice', v_invoice_id, null);
  end loop;

  v_after_discount := v_subtotal - p_discount;
  v_total := v_after_discount + v_total_tax;
  v_rounded_total := round(v_total);
  v_round_off := v_rounded_total - v_total;

  if p_amount_paid > v_rounded_total then
    raise exception 'overpayment: payment exceeds the bill total';
  end if;
  v_amount_due := v_rounded_total - p_amount_paid;

  update purchase_invoices
  set tax = v_total_tax, total = v_rounded_total, amount_paid = p_amount_paid,
      amount_due = v_amount_due, round_off = v_round_off
  where id = v_invoice_id;

  if p_supplier_id is not null and v_amount_due > 0 then
    select outstanding_amount into v_supplier_outstanding from suppliers where id = p_supplier_id;
    update suppliers set outstanding_amount = coalesce(v_supplier_outstanding, 0) + v_amount_due where id = p_supplier_id;
  end if;

  perform public._post_purchase_journal(v_invoice_id);

  return v_invoice_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.complete_sale(p_organization_id uuid, p_customer_id uuid, p_items jsonb, p_discount numeric, p_payment_method text, p_amount_paid numeric, p_idempotency_key text DEFAULT NULL::text, p_override_tax_percent numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_gross numeric := 0; v_gross_paise numeric := 0; v_total_tax numeric := 0; v_total_taxable numeric := 0;
  v_exact numeric; v_rounded_total numeric; v_round_off numeric; v_paid numeric; v_amount_due numeric;
  v_invoice_id uuid; v_invoice_number text; v_warehouse_id uuid;
  v_row record; v_item jsonb; v_count int; v_share numeric;
  v_customer_pending numeric;
  v_org_state text; v_invoice_prefix text; v_customer_state text; v_is_inter_state boolean; v_place_of_supply text;
  v_line_gross numeric; v_net numeric; v_rate numeric; v_line_tax numeric; v_taxable numeric; v_product_gst_rate numeric;
  v_amounts numeric[] := '{}'; v_shares numeric[] := '{}'; v_rems numeric[] := '{}';
  v_i int; v_left numeric; v_pick int; v_best numeric; v_num numeric;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  if p_override_tax_percent is not null and p_override_tax_percent not in (0, 5, 18, 40) then
    raise exception 'invalid_tax_rate: % is not a valid GST rate', p_override_tax_percent;
  end if;

  p_discount := round(coalesce(p_discount, 0));
  p_amount_paid := coalesce(p_amount_paid, 0);
  if p_discount < 0 then raise exception 'invalid_discount: discount cannot be negative'; end if;
  if p_amount_paid < 0 then raise exception 'invalid_amount: payment cannot be negative'; end if;

  if p_idempotency_key is not null then
    select id into v_invoice_id from sales_invoices
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_invoice_id is not null then return v_invoice_id; end if;
  end if;

  if p_customer_id is not null and not exists (
    select 1 from customers where id = p_customer_id and organization_id = p_organization_id
  ) then
    raise exception 'not_found: customer not found';
  end if;

  select state, invoice_prefix into v_org_state, v_invoice_prefix from organizations where id = p_organization_id;
  v_invoice_prefix := coalesce(v_invoice_prefix, 'INV');

  if p_customer_id is not null then
    select state into v_customer_state from customers where id = p_customer_id;
  end if;
  if v_customer_state is not null and v_org_state is not null then
    v_is_inter_state := lower(trim(v_customer_state)) <> lower(trim(v_org_state));
    v_place_of_supply := v_customer_state;
  else
    v_is_inter_state := false;
    v_place_of_supply := v_org_state;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_request: the bill has no items';
  end if;
  v_count := jsonb_array_length(p_items);
  if v_count = 0 then raise exception 'invalid_request: the bill has no items'; end if;

  -- amount of every line (price includes GST)
  for v_row in select value, ordinality as idx from jsonb_array_elements(p_items) with ordinality
  loop
    if (v_row.value->>'quantity')::int is null or (v_row.value->>'quantity')::int <= 0 then
      raise exception 'invalid_quantity: quantity must be positive';
    end if;
    if (v_row.value->>'unit_price')::numeric is null or (v_row.value->>'unit_price')::numeric < 0 then
      raise exception 'invalid_price: price cannot be negative';
    end if;
    v_amounts[v_row.idx] := (v_row.value->>'quantity')::int * (v_row.value->>'unit_price')::numeric;
    v_gross := v_gross + v_amounts[v_row.idx];
    v_gross_paise := v_gross_paise + round(v_amounts[v_row.idx] * 100);
  end loop;

  if p_discount > v_gross then
    raise exception 'invalid_discount: discount is more than the bill amount';
  end if;

  -- share the bill discount over the lines in whole rupees (largest remainder first)
  for v_i in 1..v_count loop v_shares[v_i] := 0; v_rems[v_i] := 0; end loop;
  if p_discount > 0 and v_gross_paise > 0 then
    v_left := p_discount;
    for v_i in 1..v_count loop
      v_num := p_discount * round(v_amounts[v_i] * 100);
      v_shares[v_i] := div(v_num, v_gross_paise);
      v_rems[v_i] := mod(v_num, v_gross_paise);
      v_left := v_left - v_shares[v_i];
    end loop;
    while v_left > 0 loop
      v_pick := null; v_best := -1;
      for v_i in 1..v_count loop
        if v_rems[v_i] > v_best and v_shares[v_i] + 1 <= v_amounts[v_i] then v_pick := v_i; v_best := v_rems[v_i]; end if;
      end loop;
      if v_pick is null then
        for v_i in 1..v_count loop
          if v_rems[v_i] > v_best then v_pick := v_i; v_best := v_rems[v_i]; end if;
        end loop;
      end if;
      if v_pick is null then v_pick := 1; end if;
      v_shares[v_pick] := v_shares[v_pick] + 1;
      v_rems[v_pick] := -1;
      v_left := v_left - 1;
    end loop;
  end if;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  v_invoice_number := public.next_document_number(p_organization_id, 'sales_invoice', v_invoice_prefix);

  insert into sales_invoices (
    organization_id, invoice_number, customer_id, type,
    subtotal, discount, tax, total, amount_paid, amount_due,
    payment_method, created_by, idempotency_key, place_of_supply, is_inter_state, round_off
  ) values (
    p_organization_id, v_invoice_number, p_customer_id, 'invoice',
    v_gross, p_discount, 0, 0, 0, 0,
    p_payment_method, auth.uid(), p_idempotency_key, v_place_of_supply, v_is_inter_state, 0
  )
  returning id into v_invoice_id;

  for v_row in select value, ordinality as idx from jsonb_array_elements(p_items) with ordinality
  loop
    v_item := v_row.value;
    v_line_gross := v_amounts[v_row.idx];
    v_share := v_shares[v_row.idx];
    v_net := v_line_gross - v_share;

    if p_override_tax_percent is not null then
      v_rate := p_override_tax_percent;
    else
      select gst_rate into v_product_gst_rate from products
      where id = (v_item->>'product_id')::uuid and organization_id = p_organization_id;
      v_rate := coalesce(v_product_gst_rate, 18);
    end if;

    v_line_tax := 2 * round((greatest(v_net, 0) * v_rate / (100 + v_rate)) / 2);
    v_taxable := v_net - v_line_tax;
    v_total_tax := v_total_tax + v_line_tax;
    v_total_taxable := v_total_taxable + v_taxable;

    insert into sales_invoice_items (
      invoice_id, product_id, quantity, unit_price, total,
      tax_rate, tax_amount, discount_amount, taxable_amount, price_mode
    ) values (
      v_invoice_id, (v_item->>'product_id')::uuid, (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric, v_line_gross,
      v_rate, v_line_tax, v_share, v_taxable, 'inclusive'
    );

    perform public.adjust_stock(p_organization_id, (v_item->>'product_id')::uuid, v_warehouse_id,
      -((v_item->>'quantity')::int), 'sale', 'sales_invoice', v_invoice_id, null);
  end loop;

  v_exact := v_gross - p_discount;
  v_rounded_total := round(v_exact);
  v_round_off := v_rounded_total - v_exact;
  v_paid := least(p_amount_paid, v_rounded_total);
  v_amount_due := v_rounded_total - v_paid;

  update sales_invoices
  set tax = v_total_tax, taxable_value = v_total_taxable, total = v_rounded_total,
      amount_paid = v_paid, amount_due = v_amount_due, round_off = v_round_off
  where id = v_invoice_id;

  if p_customer_id is not null and v_amount_due > 0 then
    select pending_amount into v_customer_pending from customers where id = p_customer_id;
    update customers set pending_amount = coalesce(v_customer_pending, 0) + v_amount_due where id = p_customer_id;
  end if;

  perform public._post_sale_journal(v_invoice_id);

  return v_invoice_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.confirm_purchase_bill(p_organization_id uuid, p_purchase_order_id uuid, p_supplier_invoice_number text, p_bill_date date, p_items jsonb, p_discount numeric, p_payment_method text, p_amount_paid numeric, p_idempotency_key text)
 RETURNS TABLE(out_invoice_id uuid, out_created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_po_org uuid; v_supplier uuid; v_status text; v_existing uuid;
  v_item jsonb; v_np jsonb; v_product_id uuid; v_qty int; v_rate numeric;
  v_resolved jsonb := '[]'::jsonb; v_invoice_id uuid; v_all boolean;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'invalid_request: missing request key';
  end if;

  select organization_id, supplier_id, status into v_po_org, v_supplier, v_status
  from purchase_orders where id = p_purchase_order_id for update;

  if v_po_org is null or v_po_org <> p_organization_id then
    raise exception 'not_found: purchase order not found';
  end if;

  select id into v_existing from purchase_invoices
  where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return query select v_existing, false;
    return;
  end if;

  if v_status not in ('sent', 'partially_received') then
    raise exception 'invalid_status: this order cannot accept a bill right now';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;

    v_rate := nullif(v_item->>'gst_rate', '')::numeric;

    if coalesce(v_item->>'product_id', '') <> '' then
      v_product_id := (v_item->>'product_id')::uuid;
      if not exists (select 1 from products where id = v_product_id and organization_id = p_organization_id) then
        raise exception 'not_found: product not found';
      end if;
    elsif v_item->'new_product' is not null and jsonb_typeof(v_item->'new_product') = 'object' then
      v_np := v_item->'new_product';
      if coalesce(trim(v_np->>'name'), '') = '' or coalesce(trim(v_np->>'sku'), '') = '' then
        raise exception 'invalid_product: new products need a name and SKU';
      end if;
      insert into products (
        organization_id, name, sku, barcode, category, brand, hsn,
        purchase_price, selling_price, mrp, stock, min_stock, gst_rate, price_type
      ) values (
        p_organization_id, trim(v_np->>'name'), trim(v_np->>'sku'),
        nullif(trim(coalesce(v_np->>'barcode', '')), ''),
        coalesce(nullif(trim(coalesce(v_np->>'category', '')), ''), 'accessory'),
        nullif(trim(coalesce(v_np->>'brand', '')), ''),
        nullif(trim(coalesce(v_np->>'hsn', '')), ''),
        (v_item->>'unit_cost')::numeric,
        coalesce(nullif(v_np->>'selling_price', '')::numeric, 0),
        nullif(v_np->>'mrp', '')::numeric,
        0,
        coalesce(nullif(v_np->>'min_stock', '')::int, 0),
        coalesce(v_rate, nullif(v_np->>'gst_rate', '')::numeric, 18),
        coalesce(nullif(v_np->>'price_type', ''), 'exclusive')
      )
      returning id into v_product_id;
    else
      raise exception 'invalid_product: every bill line needs a product';
    end if;

    v_resolved := v_resolved || jsonb_build_array(jsonb_build_object(
      'product_id', v_product_id,
      'quantity', v_qty,
      'unit_cost', (v_item->>'unit_cost')::numeric,
      'gst_rate', v_rate
    ));
  end loop;

  if jsonb_array_length(v_resolved) = 0 then
    raise exception 'invalid_request: the bill has no items';
  end if;

  v_invoice_id := public.complete_purchase(
    p_organization_id, v_supplier, v_resolved, p_discount, p_payment_method, p_amount_paid
  );

  update purchase_invoices
  set purchase_order_id = p_purchase_order_id,
      supplier_invoice_number = nullif(trim(coalesce(p_supplier_invoice_number, '')), ''),
      bill_date = p_bill_date,
      idempotency_key = p_idempotency_key
  where id = v_invoice_id;

  for v_item in select * from jsonb_array_elements(v_resolved)
  loop
    update purchase_order_items
    set received_quantity = received_quantity + (v_item->>'quantity')::int
    where purchase_order_id = p_purchase_order_id
      and product_id = (v_item->>'product_id')::uuid;
  end loop;

  select coalesce(bool_and(received_quantity >= quantity), false) into v_all
  from purchase_order_items where purchase_order_id = p_purchase_order_id;

  update purchase_orders
  set status = case when v_all then 'received' else 'partially_received' end
  where id = p_purchase_order_id;

  return query select v_invoice_id, true;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.create_credit_note(p_organization_id uuid, p_sales_invoice_id uuid, p_items jsonb, p_reason text DEFAULT NULL::text, p_idempotency_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_inv sales_invoices%rowtype;
  v_line record;
  v_existing uuid; v_cn_id uuid; v_warehouse_id uuid;
  v_sold int; v_returned int; v_paid numeric; v_tax_all numeric; v_factor numeric;
  v_refund numeric; v_tax_part numeric; v_cost_price numeric;
  v_total_refund numeric := 0; v_total_tax numeric := 0; v_cost numeric := 0;
  v_applied numeric; v_cash numeric; v_pending numeric;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot create returns';
  end if;

  select * into v_inv from sales_invoices
  where id = p_sales_invoice_id and organization_id = p_organization_id and type = 'invoice'
  for update;
  if not found then raise exception 'not_found: invoice not found'; end if;

  if p_idempotency_key is not null then
    select id into v_existing from credit_notes
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invalid_request: choose at least one item to return';
  end if;

  v_factor := case when (v_inv.subtotal + v_inv.tax) > 0 then v_inv.total / (v_inv.subtotal + v_inv.tax) else 1 end;

  select id into v_warehouse_id from warehouses where organization_id = p_organization_id and is_default = true limit 1;
  if v_warehouse_id is null then
    insert into warehouses (organization_id, name, is_default) values (p_organization_id, 'Main Warehouse', true)
    returning id into v_warehouse_id;
  end if;

  insert into credit_notes (
    organization_id, sales_invoice_id, customer_id, credit_note_number, reason, total, idempotency_key
  ) values (
    p_organization_id, p_sales_invoice_id, v_inv.customer_id,
    public.next_document_number(p_organization_id, 'credit_note', 'CN'),
    p_reason, 0, p_idempotency_key
  )
  returning id into v_cn_id;

  for v_line in
    select x.product_id::uuid as product_id, sum(x.quantity)::int as quantity
    from jsonb_to_recordset(p_items) as x(product_id text, quantity numeric)
    group by x.product_id
  loop
    if v_line.quantity <= 0 then raise exception 'invalid_quantity: quantity must be positive'; end if;

    select coalesce(sum(i.quantity), 0)::int,
           coalesce(sum(case when i.price_mode = 'inclusive'
                             then i.total - coalesce(i.discount_amount, 0)
                             else (i.total + coalesce(i.tax_amount, 0)) * v_factor end), 0),
           coalesce(sum(case when i.price_mode = 'inclusive'
                             then coalesce(i.tax_amount, 0)
                             else coalesce(i.tax_amount, 0) * v_factor end), 0)
    into v_sold, v_paid, v_tax_all
    from sales_invoice_items i
    where i.invoice_id = p_sales_invoice_id and i.product_id = v_line.product_id;

    if v_sold = 0 then raise exception 'not_found: that product is not on this invoice'; end if;

    select coalesce(sum(ci.quantity), 0)::int into v_returned
    from credit_note_items ci
    join credit_notes c on c.id = ci.credit_note_id
    where c.sales_invoice_id = p_sales_invoice_id and ci.product_id = v_line.product_id and c.id <> v_cn_id;

    if v_returned + v_line.quantity > v_sold then
      raise exception 'over_return: cannot return more than was sold on this invoice';
    end if;

    v_refund := round(v_paid * (v_returned + v_line.quantity) / v_sold) - round(v_paid * v_returned / v_sold);
    v_tax_part := round(v_tax_all * (v_returned + v_line.quantity) / v_sold) - round(v_tax_all * v_returned / v_sold);

    insert into credit_note_items (credit_note_id, product_id, quantity, unit_price, total)
    values (v_cn_id, v_line.product_id, v_line.quantity, v_refund / v_line.quantity, v_refund);

    select purchase_price into v_cost_price from products
    where id = v_line.product_id and organization_id = p_organization_id;
    v_cost := v_cost + v_line.quantity * coalesce(v_cost_price, 0);

    perform public.adjust_stock(p_organization_id, v_line.product_id, v_warehouse_id,
      v_line.quantity, 'return', 'credit_note', v_cn_id, null);

    v_total_refund := v_total_refund + v_refund;
    v_total_tax := v_total_tax + v_tax_part;
  end loop;

  if v_total_refund <= 0 then raise exception 'invalid_amount: nothing to refund'; end if;

  v_applied := least(v_total_refund, greatest(v_inv.amount_due, 0));
  v_cash := v_total_refund - v_applied;

  if v_applied > 0 then
    update sales_invoices set amount_due = amount_due - v_applied where id = p_sales_invoice_id;
    if v_inv.customer_id is not null then
      select pending_amount into v_pending from customers where id = v_inv.customer_id;
      update customers set pending_amount = greatest(coalesce(v_pending, 0) - v_applied, 0)
      where id = v_inv.customer_id;
    end if;
  end if;

  update credit_notes
  set total = v_total_refund, tax_amount = v_total_tax, cash_refunded = v_cash
  where id = v_cn_id;

  perform public._post_journal(
    p_organization_id, 'Credit note / return', 'credit_note', v_cn_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '4000', 'debit', v_total_refund - v_total_tax),
      jsonb_build_object('account_code', '2100', 'debit', v_total_tax),
      jsonb_build_object('account_code', '1100', 'credit', v_applied),
      jsonb_build_object('account_code', '1000', 'credit', v_cash),
      jsonb_build_object('account_code', '1200', 'debit', v_cost),
      jsonb_build_object('account_code', '5000', 'credit', v_cost)
    ),
    'creditnote:' || v_cn_id::text
  );

  return v_cn_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.create_organization_with_owner(p_name text, p_owner_name text, p_email text, p_phone text, p_gst_number text, p_address text, p_city text, p_state text, p_pincode text, p_currency text, p_timezone text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid;
  v_existing_count int;
begin
  select count(*) into v_existing_count from org_members where user_id = auth.uid();

  if v_existing_count >= 20 then
    raise exception 'org_limit_reached: you have reached the maximum shops allowed for one account';
  end if;

  insert into organizations (
    name, owner_name, email, phone, gst_number, address, city, state, pincode, currency, timezone, owner_id
  ) values (
    p_name, p_owner_name, p_email, p_phone, p_gst_number, p_address, p_city, p_state, p_pincode, p_currency, p_timezone, auth.uid()
  )
  returning id into v_org_id;

  insert into org_members (organization_id, user_id, role)
  values (v_org_id, auth.uid(), 'owner');

  return v_org_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_organization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tz text; v_today_start timestamptz; v_30 timestamptz := now() - interval '30 days'; r jsonb;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  v_tz := public._org_tz(p_organization_id);
  v_today_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;

  select jsonb_build_object(
    'todays_sales', coalesce((select sum(total) from sales_invoices
      where organization_id = p_organization_id and type = 'invoice' and created_at >= v_today_start), 0),
    'todays_orders', (select count(*) from sales_invoices
      where organization_id = p_organization_id and type = 'invoice' and created_at >= v_today_start),
    'total_revenue', round(
      coalesce((select sum(
          coalesce(taxable_value, subtotal - discount)
          - case when total > 0 then written_off * coalesce(taxable_value, subtotal - discount) / total else 0 end)
        from sales_invoices where organization_id = p_organization_id and type = 'invoice'), 0)
      - coalesce((select sum(total - tax_amount) from credit_notes where organization_id = p_organization_id), 0)),
    'inventory_value', coalesce((select sum(stock * purchase_price) from products
      where organization_id = p_organization_id), 0),
    'low_stock_count', (select count(*) from products
      where organization_id = p_organization_id and stock <= min_stock),
    'low_stock', coalesce((select jsonb_agg(x) from (
      select name, stock, min_stock from products
      where organization_id = p_organization_id and stock <= min_stock
      order by (stock - min_stock) limit 5) x), '[]'::jsonb),
    'customers_count', (select count(*) from customers where organization_id = p_organization_id),
    'suppliers_count', (select count(*) from suppliers where organization_id = p_organization_id),
    'customer_dues', coalesce((select sum(pending_amount) from customers where organization_id = p_organization_id), 0),
    'supplier_dues', coalesce((select sum(outstanding_amount) from suppliers where organization_id = p_organization_id), 0),
    'pending_repairs', (select count(*) from repair_tickets
      where organization_id = p_organization_id and status not in ('delivered', 'cancelled')),
    'top_product', (select jsonb_build_object('name', t.name, 'qty', t.qty) from (
      select p.name, sum(i.quantity) as qty
      from sales_invoice_items i
      join sales_invoices s on s.id = i.invoice_id
      join products p on p.id = i.product_id
      where s.organization_id = p_organization_id and s.type = 'invoice' and s.created_at >= v_30
      group by p.name order by qty desc limit 1) t)
  ) into r;

  return r;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_gst_report(p_organization_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_tz text; r jsonb;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see the GST report';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'invalid_request: choose a start and an end date';
  end if;
  v_tz := public._org_tz(p_organization_id);

  with inv as (
    select s.id, s.invoice_number as number, (s.created_at at time zone v_tz)::date as date,
           coalesce(s.is_inter_state, false) as inter,
           coalesce(s.taxable_value, s.subtotal - s.discount) as taxable, coalesce(s.tax, 0) as tax, s.total,
           c.name as customer, nullif(trim(c.gst), '') as gstin
    from sales_invoices s left join customers c on c.id = s.customer_id
    where s.organization_id = p_organization_id and s.type = 'invoice'
      and (s.created_at at time zone v_tz)::date between p_from and p_to
  ), cn as (
    select c.id, c.credit_note_number as number, (c.created_at at time zone v_tz)::date as date,
           s.invoice_number as invoice_number, coalesce(s.is_inter_state, false) as inter,
           c.total - coalesce(c.tax_amount, 0) as taxable, coalesce(c.tax_amount, 0) as tax, c.total,
           cu.name as customer, nullif(trim(cu.gst), '') as gstin
    from credit_notes c
    join sales_invoices s on s.id = c.sales_invoice_id
    left join customers cu on cu.id = c.customer_id
    where c.organization_id = p_organization_id
      and (c.created_at at time zone v_tz)::date between p_from and p_to
  ), pur as (
    select p.id, p.invoice_number as number,
           coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) as date,
           coalesce(p.is_inter_state, false) as inter, p.subtotal - coalesce(p.discount, 0) as taxable,
           coalesce(p.tax, 0) as tax, su.name as supplier, nullif(trim(su.gst), '') as gstin
    from purchase_invoices p left join suppliers su on su.id = p.supplier_id
    where p.organization_id = p_organization_id
      and coalesce(p.bill_date::date, (p.created_at at time zone v_tz)::date) between p_from and p_to
  )
  select jsonb_build_object(
    'sales', jsonb_build_object(
      'intra', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where not inter),
      'inter', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where inter),
      'b2c',   (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from inv where gstin is null),
      'b2b',   coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'customer', customer, 'gstin', gstin,
                           'inter', inter, 'taxable', taxable, 'tax', tax, 'total', total) order by date, number) from inv where gstin is not null), '[]'::jsonb)
    ),
    'returns', jsonb_build_object(
      'intra', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from cn where not inter),
      'inter', (select jsonb_build_object('count', count(*), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax), 0)) from cn where inter),
      'list',  coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'invoice_number', invoice_number,
                           'customer', customer, 'gstin', gstin, 'inter', inter, 'taxable', taxable, 'tax', tax, 'total', total) order by date, number) from cn), '[]'::jsonb)
    ),
    'hsn', coalesce((select jsonb_agg(h order by h.hsn) from (
        select coalesce(nullif(trim(p.hsn), ''), 'N/A') as hsn, sum(i.quantity) as qty,
               sum(coalesce(i.taxable_amount, i.total)) as taxable
        from sales_invoice_items i
        join sales_invoices s on s.id = i.invoice_id
        left join products p on p.id = i.product_id
        where s.organization_id = p_organization_id and s.type = 'invoice'
          and (s.created_at at time zone v_tz)::date between p_from and p_to
        group by coalesce(nullif(trim(p.hsn), ''), 'N/A')) h), '[]'::jsonb),
    'purchases', jsonb_build_object(
      'intra_tax', (select coalesce(sum(tax), 0) from pur where not inter),
      'inter_tax', (select coalesce(sum(tax), 0) from pur where inter),
      'list', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'number', number, 'date', date, 'supplier', supplier, 'gstin', gstin,
                         'inter', inter, 'taxable', taxable, 'tax', tax) order by date, number) from pur), '[]'::jsonb)
    )
  ) into r;

  return r;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_product_categories(p_organization_id uuid)
 RETURNS TABLE(category text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct p.category
  from products p
  where p.organization_id = p_organization_id
    and p.category is not null
    and p.category <> ''
    and exists (
      select 1 from org_members m
      where m.organization_id = p_organization_id and m.user_id = auth.uid()
    )
  order by p.category;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_profit_loss(p_organization_id uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tz text; v_start timestamptz; v_end timestamptz;
  v_sales numeric; v_returns numeric; v_cogs numeric; v_returned_cost numeric;
  v_expenses jsonb; v_expenses_total numeric; v_invoices int;
begin
  if not exists (
    select 1 from org_members
    where organization_id = p_organization_id and user_id = auth.uid()
      and role in ('owner', 'admin', 'manager', 'accountant')
  ) then
    raise exception 'not_authorized: only owners, admins, managers and accountants can see profit and loss';
  end if;

  v_tz := public._org_tz(p_organization_id);
  v_start := case when p_from is null then '-infinity'::timestamptz else (p_from::timestamp at time zone v_tz) end;
  v_end := case when p_to is null then 'infinity'::timestamptz else ((p_to + 1)::timestamp at time zone v_tz) end;

  select count(*),
         coalesce(sum(
           coalesce(taxable_value, subtotal - discount)
           - case when total > 0 then written_off * coalesce(taxable_value, subtotal - discount) / total else 0 end), 0)
  into v_invoices, v_sales
  from sales_invoices
  where organization_id = p_organization_id and type = 'invoice' and created_at >= v_start and created_at < v_end;

  select coalesce(sum(total - tax_amount), 0) into v_returns
  from credit_notes
  where organization_id = p_organization_id and created_at >= v_start and created_at < v_end;

  select coalesce(sum(i.quantity * coalesce(p.purchase_price, 0)), 0) into v_cogs
  from sales_invoice_items i
  join sales_invoices s on s.id = i.invoice_id
  left join products p on p.id = i.product_id
  where s.organization_id = p_organization_id and s.type = 'invoice' and s.created_at >= v_start and s.created_at < v_end;

  select coalesce(sum(ci.quantity * coalesce(p.purchase_price, 0)), 0) into v_returned_cost
  from credit_note_items ci
  join credit_notes c on c.id = ci.credit_note_id
  left join products p on p.id = ci.product_id
  where c.organization_id = p_organization_id and c.created_at >= v_start and c.created_at < v_end;

  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'amount', x.amount) order by x.amount desc), '[]'::jsonb),
         coalesce(sum(x.amount), 0)
  into v_expenses, v_expenses_total
  from (
    select coalesce(ec.name, 'Uncategorized') as name, sum(e.amount) as amount
    from expenses e
    left join expense_categories ec on ec.id = e.category_id
    where e.organization_id = p_organization_id
      and e.expense_date >= (case when p_from is null then date '0001-01-01' else p_from end)
      and e.expense_date <= (case when p_to is null then date '9999-12-31' else p_to end)
    group by coalesce(ec.name, 'Uncategorized')
  ) x;

  return jsonb_build_object(
    'invoice_count', v_invoices,
    'sales', round(v_sales - v_returns),
    'returns', round(v_returns),
    'cogs', round(v_cogs - v_returned_cost),
    'expenses', v_expenses,
    'expenses_total', v_expenses_total
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_tally_export(p_organization_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tz text; v_org jsonb;
  v_sales jsonb; v_returns jsonb; v_receipts jsonb; v_writeoffs jsonb;
  v_purchases jsonb; v_payments jsonb; v_expenses jsonb; v_parties jsonb;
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
               sum(coalesce(i.taxable_amount, i.total - coalesce(i.discount_amount, 0) - coalesce(i.tax_amount, 0))) as taxable,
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
    from jsonb_array_elements(v_sales || v_returns || v_receipts || v_writeoffs || v_purchases || v_payments) e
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
    'purchases', v_purchases, 'payments', v_payments, 'expenses', v_expenses, 'parties', v_parties
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.is_org_admin(org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from org_members
    where organization_id = org_id
    and user_id = auth.uid()
    and role in ('owner','admin')
  )
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.mark_quotation_converted(p_quotation_id uuid, p_invoice_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org_id uuid; v_type text; v_already_converted uuid;
begin
  select organization_id, type, converted_to_invoice_id into v_org_id, v_type, v_already_converted
  from sales_invoices where id = p_quotation_id for update;

  if v_org_id is null then raise exception 'not_found: document does not exist'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if v_type not in ('quotation', 'sales_order') then
    raise exception 'invalid_status: this record cannot be converted';
  end if;
  if v_already_converted is not null then
    raise exception 'invalid_status: this document has already been converted';
  end if;

  update sales_invoices set converted_to_invoice_id = p_invoice_id where id = p_quotation_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.next_document_number(p_organization_id uuid, p_counter_type text, p_prefix text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_next bigint; v_tz text; v_prefix text;
begin
  if not exists (select 1 from org_members where organization_id = p_organization_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  v_tz := public._org_tz(p_organization_id);
  -- PREFIX-YYYYMM-00001 is 13 characters plus the prefix; GST allows 16 in total
  v_prefix := left(coalesce(nullif(trim(p_prefix), ''), 'INV'), 3);

  insert into invoice_counters (organization_id, counter_type, next_value)
  values (p_organization_id, p_counter_type, 2)
  on conflict (organization_id, counter_type)
  do update set next_value = invoice_counters.next_value + 1
  returning next_value - 1 into v_next;

  return v_prefix || '-' || to_char(now() at time zone v_tz, 'YYYYMM') || '-' || lpad(v_next::text, 5, '0');
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.post_journal_entry(p_organization_id uuid, p_description text, p_reference_type text, p_reference_id uuid, p_lines jsonb, p_dedupe_key text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_role text; v_existing uuid; v_amount numeric;
begin
  select role into v_role from org_members
  where organization_id = p_organization_id and user_id = auth.uid()
  limit 1;
  if v_role is null then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  -- repeating something that is already posted is harmless
  if p_dedupe_key is not null then
    select id into v_existing from journal_entries
    where organization_id = p_organization_id and dedupe_key = p_dedupe_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  if p_reference_id is not null then
    if p_reference_type = 'sales_invoice' and exists (
      select 1 from sales_invoices
      where id = p_reference_id and organization_id = p_organization_id and type = 'invoice'
    ) then
      return public._post_sale_journal(p_reference_id);
    end if;

    if p_reference_type = 'purchase_invoice' and exists (
      select 1 from purchase_invoices where id = p_reference_id and organization_id = p_organization_id
    ) then
      return public._post_purchase_journal(p_reference_id);
    end if;

    if p_reference_type = 'expense' then
      select amount into v_amount from expenses
      where id = p_reference_id and organization_id = p_organization_id;
      if found and coalesce(v_amount, 0) > 0 then
        return public._post_journal(
          p_organization_id, 'Expense', 'expense', p_reference_id,
          jsonb_build_array(
            jsonb_build_object('account_code', '5100', 'debit', v_amount),
            jsonb_build_object('account_code', '1000', 'credit', v_amount)
          ),
          'expense:' || p_reference_id::text
        );
      end if;
    end if;
  end if;

  if v_role not in ('owner', 'admin', 'manager', 'accountant') then
    raise exception 'not_authorized: your role cannot post manual accounting entries';
  end if;

  return public._post_journal(
    p_organization_id, p_description, p_reference_type, p_reference_id, p_lines, p_dedupe_key
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.record_purchase_payment(p_invoice_id uuid, p_amount numeric, p_payment_method text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_amount_due numeric; v_supplier_id uuid; v_supplier_outstanding numeric; v_payment_id uuid;
begin
  select organization_id, amount_due, supplier_id into v_org_id, v_amount_due, v_supplier_id
  from purchase_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot record payments';
  end if;
  if p_amount <= 0 then raise exception 'invalid_amount: payment amount must be positive'; end if;
  if p_amount > v_amount_due then raise exception 'overpayment: payment exceeds amount due'; end if;

  insert into purchase_payments (organization_id, invoice_id, amount, payment_method, created_by)
  values (v_org_id, p_invoice_id, p_amount, p_payment_method, auth.uid())
  returning id into v_payment_id;

  update purchase_invoices set amount_paid = amount_paid + p_amount, amount_due = amount_due - p_amount
  where id = p_invoice_id;

  if v_supplier_id is not null then
    select outstanding_amount into v_supplier_outstanding from suppliers where id = v_supplier_id;
    update suppliers set outstanding_amount = greatest(coalesce(v_supplier_outstanding, 0) - p_amount, 0)
    where id = v_supplier_id;
  end if;

  perform public._post_journal(
    v_org_id, 'Supplier payment', 'purchase_payment', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '2000', 'debit', p_amount),
      jsonb_build_object('account_code', '1000', 'credit', p_amount)
    ),
    'purchasepay:' || v_payment_id::text
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.record_sale_payment(p_invoice_id uuid, p_amount numeric, p_payment_method text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_amount_due numeric; v_customer_id uuid; v_customer_pending numeric; v_payment_id uuid;
begin
  select organization_id, amount_due, customer_id into v_org_id, v_amount_due, v_customer_id
  from sales_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot record payments';
  end if;
  if p_amount <= 0 then raise exception 'invalid_amount: payment amount must be positive'; end if;
  if p_amount > v_amount_due then raise exception 'overpayment: payment exceeds amount due'; end if;

  insert into sales_payments (organization_id, invoice_id, amount, payment_method, created_by)
  values (v_org_id, p_invoice_id, p_amount, p_payment_method, auth.uid())
  returning id into v_payment_id;

  update sales_invoices set amount_paid = amount_paid + p_amount, amount_due = amount_due - p_amount
  where id = p_invoice_id;

  if v_customer_id is not null then
    select pending_amount into v_customer_pending from customers where id = v_customer_id;
    update customers set pending_amount = greatest(coalesce(v_customer_pending, 0) - p_amount, 0)
    where id = v_customer_id;
  end if;

  perform public._post_journal(
    v_org_id, 'Payment received', 'sales_payment', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '1000', 'debit', p_amount),
      jsonb_build_object('account_code', '1100', 'credit', p_amount)
    ),
    'salepay:' || v_payment_id::text
  );
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.set_repair_tax(p_repair_id uuid, p_tax_percent numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_labor_cost numeric; v_actual_cost numeric; v_tax numeric;
begin
  select organization_id, labor_cost, actual_cost into v_org_id, v_labor_cost, v_actual_cost
  from repair_tickets where id = p_repair_id for update;

  if v_org_id is null then raise exception 'not_found: repair ticket not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if p_tax_percent not in (0, 5, 18, 40) then
    raise exception 'invalid_tax_rate: % is not a valid GST rate', p_tax_percent;
  end if;

  v_tax := ((coalesce(v_labor_cost, 0) + coalesce(v_actual_cost, 0)) * p_tax_percent) / 100;

  update repair_tickets set tax_percent = p_tax_percent, tax_amount = v_tax
  where id = p_repair_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.toggle_reconciled(p_line_id uuid, p_reconciled boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid;
begin
  select je.organization_id into v_org_id
  from journal_entry_lines jel
  join journal_entries je on je.id = jel.journal_entry_id
  where jel.id = p_line_id;

  if v_org_id is null then
    raise exception 'not_found: journal line does not exist';
  end if;

  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;

  update journal_entry_lines set reconciled = p_reconciled where id = p_line_id;
end;
$function$;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.user_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select organization_id from org_members where user_id = auth.uid() $function$
;

-- SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.write_off_sale_balance(p_invoice_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid; v_amount_due numeric; v_customer_id uuid; v_customer_pending numeric;
  v_tax numeric; v_total numeric; v_gst_part numeric; v_rev_part numeric;
begin
  select organization_id, amount_due, customer_id, tax, total
  into v_org_id, v_amount_due, v_customer_id, v_tax, v_total
  from sales_invoices where id = p_invoice_id for update;

  if v_org_id is null then raise exception 'not_found: invoice not found'; end if;
  if not exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid()) then
    raise exception 'not_authorized: you are not a member of this organization';
  end if;
  if exists (select 1 from org_members where organization_id = v_org_id and user_id = auth.uid() and role = 'mechanic') then
    raise exception 'not_authorized: your role cannot write off balances';
  end if;
  if v_amount_due <= 0 then raise exception 'invalid_amount: nothing is due on this invoice'; end if;

  update sales_invoices set written_off = written_off + v_amount_due, amount_due = 0
  where id = p_invoice_id;

  if v_customer_id is not null then
    select pending_amount into v_customer_pending from customers where id = v_customer_id;
    update customers set pending_amount = greatest(coalesce(v_customer_pending, 0) - v_amount_due, 0)
    where id = v_customer_id;
  end if;

  v_gst_part := case when v_total > 0 then least(v_amount_due, round(v_amount_due * v_tax / v_total)) else 0 end;
  v_rev_part := v_amount_due - v_gst_part;

  perform public._post_journal(
    v_org_id, 'Balance written off as discount', 'sales_invoice_writeoff', p_invoice_id,
    jsonb_build_array(
      jsonb_build_object('account_code', '4000', 'debit', v_rev_part),
      jsonb_build_object('account_code', '2100', 'debit', v_gst_part),
      jsonb_build_object('account_code', '1100', 'credit', v_amount_due)
    ),
    'writeoff:' || p_invoice_id::text
  );
end;
$function$;

CREATE TRIGGER products_barcode_guard BEFORE INSERT OR UPDATE OF barcode ON public.products FOR EACH ROW EXECUTE FUNCTION _products_barcode_guard();

alter table public.accounting_failures enable row level security;

alter table public.backup_files enable row level security;

alter table public.barcode_counters enable row level security;

alter table public.chart_of_accounts enable row level security;

alter table public.coupons enable row level security;

alter table public.credit_note_items enable row level security;

alter table public.credit_notes enable row level security;

alter table public.customer_communications enable row level security;

alter table public.customers enable row level security;

alter table public.employees enable row level security;

alter table public.expense_categories enable row level security;

alter table public.expenses enable row level security;

alter table public.feedback enable row level security;

alter table public.invoice_counters enable row level security;

alter table public.journal_entries enable row level security;

alter table public.journal_entry_lines enable row level security;

alter table public.leads enable row level security;

alter table public.org_members enable row level security;

alter table public.organizations enable row level security;

alter table public.platform_admins enable row level security;

alter table public.price_change_log enable row level security;

alter table public.products enable row level security;

alter table public.purchase_invoice_attachments enable row level security;

alter table public.purchase_invoice_items enable row level security;

alter table public.purchase_invoices enable row level security;

alter table public.purchase_order_items enable row level security;

alter table public.purchase_orders enable row level security;

alter table public.purchase_payments enable row level security;

alter table public.repair_parts enable row level security;

alter table public.repair_status_logs enable row level security;

alter table public.repair_tickets enable row level security;

alter table public.sales_invoice_items enable row level security;

alter table public.sales_invoices enable row level security;

alter table public.sales_payments enable row level security;

alter table public.stock_ledger enable row level security;

alter table public.suppliers enable row level security;

alter table public.terms_acceptances enable row level security;

alter table public.warehouse_stock enable row level security;

alter table public.warehouses enable row level security;

create policy "members can insert accounting failures" on public.accounting_failures for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update accounting failures" on public.accounting_failures for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view accounting failures" on public.accounting_failures for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "owners and admins can view backups" on public.backup_files for SELECT using ((EXISTS ( SELECT 1
   FROM org_members m
  WHERE ((m.organization_id = backup_files.organization_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::member_role, 'admin'::member_role]))))));

create policy "financial roles can view chart of accounts" on public.chart_of_accounts for SELECT using ((EXISTS ( SELECT 1
   FROM org_members
  WHERE ((org_members.organization_id = chart_of_accounts.organization_id) AND (org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['owner'::member_role, 'admin'::member_role, 'manager'::member_role, 'accountant'::member_role]))))));

create policy "members can insert chart of accounts" on public.chart_of_accounts for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert coupons" on public.coupons for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view coupons" on public.coupons for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert credit note items" on public.credit_note_items for INSERT with check ((credit_note_id IN ( SELECT credit_notes.id
   FROM credit_notes
  WHERE (credit_notes.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view credit note items" on public.credit_note_items for SELECT using ((credit_note_id IN ( SELECT credit_notes.id
   FROM credit_notes
  WHERE (credit_notes.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert credit notes" on public.credit_notes for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view credit notes" on public.credit_notes for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert communications" on public.customer_communications for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view communications" on public.customer_communications for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete customers" on public.customers for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert customers" on public.customers for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update customers" on public.customers for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view customers" on public.customers for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete employees" on public.employees for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert employees" on public.employees for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update employees" on public.employees for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view employees" on public.employees for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert expense categories" on public.expense_categories for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view expense categories" on public.expense_categories for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert expenses" on public.expenses for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view expenses" on public.expenses for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert feedback" on public.feedback for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view own org feedback" on public.feedback for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "financial roles can view journal entries" on public.journal_entries for SELECT using ((EXISTS ( SELECT 1
   FROM org_members
  WHERE ((org_members.organization_id = journal_entries.organization_id) AND (org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['owner'::member_role, 'admin'::member_role, 'manager'::member_role, 'accountant'::member_role]))))));

create policy "financial roles can view journal entry lines" on public.journal_entry_lines for SELECT using ((journal_entry_id IN ( SELECT je.id
   FROM (journal_entries je
     JOIN org_members m ON ((m.organization_id = je.organization_id)))
  WHERE ((m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::member_role, 'admin'::member_role, 'manager'::member_role, 'accountant'::member_role]))))));

create policy "members can delete leads" on public.leads for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert leads" on public.leads for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update leads" on public.leads for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view leads" on public.leads for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view org members" on public.org_members for SELECT using (((user_id = auth.uid()) OR (organization_id IN ( SELECT user_org_ids() AS user_org_ids))));

create policy "owners and admins can add members" on public.org_members for INSERT with check ((is_org_admin(organization_id) OR ((user_id = auth.uid()) AND (role = 'owner'::member_role) AND (EXISTS ( SELECT 1
   FROM organizations
  WHERE ((organizations.id = org_members.organization_id) AND (organizations.owner_id = auth.uid())))))));

create policy "owners and admins can delete members" on public.org_members for DELETE using (is_org_admin(organization_id));

create policy "owners and admins can update members" on public.org_members for UPDATE using (is_org_admin(organization_id));

create policy "Allow authenticated users to insert organizations" on public.organizations for INSERT with check ((auth.uid() = owner_id));

create policy "Users can update their own organization" on public.organizations for UPDATE using ((auth.uid() = owner_id)) with check ((auth.uid() = owner_id));

create policy "Users can view their own organization" on public.organizations for SELECT using ((auth.uid() = owner_id));

create policy "members can view their org" on public.organizations for SELECT using ((id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "owners and admins can update org" on public.organizations for UPDATE using ((id IN ( SELECT org_members.organization_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['owner'::member_role, 'admin'::member_role]))))));

create policy "users can check own admin status" on public.platform_admins for SELECT using ((user_id = auth.uid()));

create policy "members can insert price change log" on public.price_change_log for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view price change log" on public.price_change_log for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete products" on public.products for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert products" on public.products for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update products" on public.products for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view products" on public.products for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete purchase attachments" on public.purchase_invoice_attachments for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert purchase attachments" on public.purchase_invoice_attachments for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view purchase attachments" on public.purchase_invoice_attachments for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert purchase invoice items" on public.purchase_invoice_items for INSERT with check ((purchase_invoice_id IN ( SELECT purchase_invoices.id
   FROM purchase_invoices
  WHERE (purchase_invoices.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view purchase invoice items" on public.purchase_invoice_items for SELECT using ((purchase_invoice_id IN ( SELECT purchase_invoices.id
   FROM purchase_invoices
  WHERE (purchase_invoices.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert purchase invoices" on public.purchase_invoices for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view purchase invoices" on public.purchase_invoices for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert po items" on public.purchase_order_items for INSERT with check ((purchase_order_id IN ( SELECT purchase_orders.id
   FROM purchase_orders
  WHERE (purchase_orders.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view po items" on public.purchase_order_items for SELECT using ((purchase_order_id IN ( SELECT purchase_orders.id
   FROM purchase_orders
  WHERE (purchase_orders.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert purchase orders" on public.purchase_orders for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update purchase orders" on public.purchase_orders for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view purchase orders" on public.purchase_orders for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view purchase payments" on public.purchase_payments for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert repair parts" on public.repair_parts for INSERT with check ((repair_id IN ( SELECT repair_tickets.id
   FROM repair_tickets
  WHERE (repair_tickets.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view repair parts" on public.repair_parts for SELECT using ((repair_id IN ( SELECT repair_tickets.id
   FROM repair_tickets
  WHERE (repair_tickets.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert repair status logs" on public.repair_status_logs for INSERT with check ((repair_id IN ( SELECT repair_tickets.id
   FROM repair_tickets
  WHERE (repair_tickets.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view repair status logs" on public.repair_status_logs for SELECT using ((repair_id IN ( SELECT repair_tickets.id
   FROM repair_tickets
  WHERE (repair_tickets.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert repair tickets" on public.repair_tickets for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update repair tickets" on public.repair_tickets for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view repair tickets" on public.repair_tickets for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert sales invoice items" on public.sales_invoice_items for INSERT with check ((invoice_id IN ( SELECT sales_invoices.id
   FROM sales_invoices
  WHERE (sales_invoices.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can view sales invoice items" on public.sales_invoice_items for SELECT using ((invoice_id IN ( SELECT sales_invoices.id
   FROM sales_invoices
  WHERE (sales_invoices.organization_id IN ( SELECT user_org_ids() AS user_org_ids)))));

create policy "members can insert sales invoices" on public.sales_invoices for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view sales invoices" on public.sales_invoices for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view sales payments" on public.sales_payments for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert stock ledger" on public.stock_ledger for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view stock ledger" on public.stock_ledger for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete suppliers" on public.suppliers for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert suppliers" on public.suppliers for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update suppliers" on public.suppliers for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view suppliers" on public.suppliers for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "users can insert own acceptance" on public.terms_acceptances for INSERT with check ((user_id = auth.uid()));

create policy "users can view own acceptance" on public.terms_acceptances for SELECT using ((user_id = auth.uid()));

create policy "members can manage warehouse stock" on public.warehouse_stock for ALL using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids))) with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view warehouse stock" on public.warehouse_stock for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can delete warehouses" on public.warehouses for DELETE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can insert warehouses" on public.warehouses for INSERT with check ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can update warehouses" on public.warehouses for UPDATE using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

create policy "members can view warehouses" on public.warehouses for SELECT using ((organization_id IN ( SELECT user_org_ids() AS user_org_ids)));

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

grant execute on all functions in schema public to authenticated, service_role;

revoke execute on function public._org_tz(uuid) from public, anon, authenticated;

revoke execute on function public._post_journal(uuid, text, text, uuid, jsonb, text) from public, anon, authenticated;

revoke execute on function public._post_sale_journal(uuid) from public, anon, authenticated;

revoke execute on function public._post_purchase_journal(uuid) from public, anon, authenticated;
revoke all on public.barcode_counters from anon, authenticated;
revoke execute on function public._next_product_barcode(uuid), public._products_barcode_guard() from public, anon, authenticated;

commit;

-- Check: tables = 39 or more
select count(*) as tables from pg_tables where schemaname = 'public';
