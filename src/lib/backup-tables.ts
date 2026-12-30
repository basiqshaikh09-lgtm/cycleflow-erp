// Which database table each sheet of a backup file comes from. Used to make a backup and to restore one.
export interface TableSpec {
  sheet: string;
  table: string;
  parent?: string; // for tables that belong to a parent record (no organization_id of their own)
  byId?: boolean; // the organization's own row
  orderBy?: string; // unique column to page by (default "id")
  noRestore?: boolean; // kept in the file for reading, never loaded back
}

export const BACKUP_TABLES: TableSpec[] = [
  { sheet: "Shop", table: "organizations", byId: true },
  { sheet: "Products", table: "products" },
  { sheet: "Customers", table: "customers" },
  { sheet: "Suppliers", table: "suppliers" },
  { sheet: "Employees", table: "employees" },
  { sheet: "Employee Pay", table: "employee_pay", orderBy: "employee_id" },
  { sheet: "Attendance", table: "employee_attendance" },
  { sheet: "Employee Payments", table: "employee_payments" },
  { sheet: "Sales", table: "sales_invoices" },
  { sheet: "Sale Items", table: "sales_invoice_items", parent: "sales_invoices" },
  { sheet: "Sale Payments", table: "sales_payments" },
  { sheet: "Returns", table: "credit_notes" },
  { sheet: "Return Items", table: "credit_note_items", parent: "credit_notes" },
  { sheet: "Purchases", table: "purchase_invoices" },
  { sheet: "Purchase Items", table: "purchase_invoice_items", parent: "purchase_invoices" },
  { sheet: "Purchase Payments", table: "purchase_payments" },
  { sheet: "Purchase Returns", table: "debit_notes" },
  { sheet: "Purchase Return Items", table: "debit_note_items", parent: "debit_notes" },
  { sheet: "Purchase Orders", table: "purchase_orders" },
  { sheet: "Order Items", table: "purchase_order_items", parent: "purchase_orders" },
  { sheet: "Repairs", table: "repair_tickets" },
  { sheet: "Repair Parts", table: "repair_parts", parent: "repair_tickets" },
  { sheet: "Repair History", table: "repair_status_logs", parent: "repair_tickets" },
  { sheet: "Expenses", table: "expenses" },
  { sheet: "Expense Categories", table: "expense_categories" },
  { sheet: "Warehouses", table: "warehouses" },
  { sheet: "Warehouse Stock", table: "warehouse_stock" },
  { sheet: "Stock History", table: "stock_ledger" },
  { sheet: "Opening Balances", table: "opening_balances", orderBy: "organization_id" },
  { sheet: "Chart of Accounts", table: "chart_of_accounts" },
  { sheet: "Journal Entries", table: "journal_entries" },
  { sheet: "Journal Lines", table: "journal_entry_lines", parent: "journal_entries" },
  { sheet: "Coupons", table: "coupons" },
  { sheet: "Leads", table: "leads" },
  { sheet: "Customer Notes", table: "customer_communications" },
  { sheet: "Price Changes", table: "price_change_log" },
  { sheet: "Month Lock", table: "period_locks", orderBy: "organization_id" },
  { sheet: "Cash Counts", table: "cash_counts" },
  { sheet: "Cash Moved", table: "cash_moves" },
  { sheet: "Corrected Bills", table: "bill_versions" }, // each bill as it was before a correction
  { sheet: "Offline Bills", table: "offline_bills", noRestore: true }, // the real bills are in Sales
  { sheet: "Activity History", table: "audit_log", noRestore: true },
  { sheet: "Bill Counters", table: "invoice_counters", orderBy: "counter_type" },
  { sheet: "Barcode Counter", table: "barcode_counters", orderBy: "organization_id" },
];
