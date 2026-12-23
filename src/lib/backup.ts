import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectColumns, normalizeCell } from "./backup-format";

interface TableSpec {
  sheet: string;
  table: string;
  parent?: string; // for tables that belong to a parent record (no organization_id of their own)
  byId?: boolean; // the organization's own row
  orderBy?: string; // unique column to page by (default "id")
}

const TABLES: TableSpec[] = [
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
];

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function fetchAll(supabase: SupabaseClient, spec: TableSpec, orgId: string) {
  const rows: Record<string, unknown>[] = [];
  const size = 1000;

  for (let from = 0; ; from += size) {
    let query: any;
    if (spec.parent) {
      query = supabase
        .from(spec.table)
        .select(`*, ${spec.parent}!inner(organization_id)`)
        .eq(`${spec.parent}.organization_id`, orgId);
    } else if (spec.byId) {
      query = supabase.from(spec.table).select("*").eq("id", orgId);
    } else {
      query = supabase.from(spec.table).select("*").eq("organization_id", orgId);
    }

    const { data, error } = await query.order(spec.orderBy ?? "id").range(from, from + size - 1);
    if (error) throw new Error(error.message);

    const batch: Record<string, unknown>[] = data ?? [];
    for (const row of batch) {
      if (spec.parent) delete row[spec.parent];
      rows.push(row);
    }
    if (batch.length < size) break;
  }

  return rows;
}

export function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

export async function buildBackup(supabase: SupabaseClient, orgId: string, orgName: string) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CycleFlow ERP";
  workbook.created = new Date();

  const readMe = workbook.addWorksheet("Read Me");
  const counts: { sheet: string; rows: number }[] = [];
  const skipped: { sheet: string; reason: string }[] = [];

  for (const spec of TABLES) {
    try {
      const rows = await fetchAll(supabase, spec, orgId);
      const sheet = workbook.addWorksheet(spec.sheet);
      const columns = collectColumns(rows);

      if (rows.length === 0) {
        sheet.addRow(["No records yet"]);
      } else {
        sheet.columns = columns.map((c) => ({
          header: c,
          key: c,
          width: Math.min(Math.max(c.length + 2, 12), 40),
        }));
        sheet.getRow(1).font = { bold: true };
        sheet.views = [{ state: "frozen", ySplit: 1 }];
        for (const row of rows) {
          sheet.addRow(columns.map((c) => normalizeCell(row[c])));
        }
      }
      counts.push({ sheet: spec.sheet, rows: rows.length });
    } catch (err: any) {
      skipped.push({ sheet: spec.sheet, reason: err?.message ?? "Could not be read" });
    }
  }

  const createdAt = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  readMe.getColumn(1).width = 28;
  readMe.getColumn(2).width = 60;
  readMe.addRow(["CycleFlow backup"]).font = { bold: true, size: 14 };
  readMe.addRow(["Shop", orgName]);
  readMe.addRow(["Created", createdAt]);
  readMe.addRow([]);
  readMe.addRow(["This file is a safety copy of your shop's data. Keep it somewhere safe."]);
  readMe.addRow(["To restore your data, send this file to CycleFlow support."]);
  readMe.addRow([]);
  readMe.addRow(["Sheet", "Records"]).font = { bold: true };
  for (const c of counts) readMe.addRow([c.sheet, c.rows]);
  if (skipped.length > 0) {
    readMe.addRow([]);
    readMe.addRow(["Could not be included"]).font = { bold: true, color: { argb: "FFB45309" } };
    for (const s of skipped) readMe.addRow([s.sheet, s.reason]);
  }

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const totalRows = counts.reduce((sum, c) => sum + c.rows, 0);
  return { buffer, counts, skipped, totalRows };
}