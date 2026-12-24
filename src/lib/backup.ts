import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectColumns, normalizeCell } from "./backup-format";
import { BACKUP_TABLES, type TableSpec } from "./backup-tables";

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

  for (const spec of BACKUP_TABLES) {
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
  readMe.addRow(["To restore: create a new shop in CycleFlow, then Settings, Backup, Restore from a backup file."]);
  readMe.addRow(["Not included: logins and team members, the logo, photos of supplier bills."]);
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