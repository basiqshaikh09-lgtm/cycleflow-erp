import type { SupabaseClient } from "@supabase/supabase-js";
import { BACKUP_TABLES } from "./backup-tables";

export type Row = Record<string, string | number | boolean | null>;
export interface ParsedBackup {
  shopName: string;
  createdAt: string;
  tables: { sheet: string; table: string; rows: Row[] }[];
  missingFromBackup: string[]; // sheets the backup itself could not include
}

const CHUNK = 500;

// Excel can hold more than plain values (formulas, links, formatted text, dates): take what is shown.
export function cellValue(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return v.toISOString();
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
  if ("result" in o) return cellValue(o.result);
  if ("text" in o) return cellValue(o.text);
  return null;
}

// Reads a CycleFlow backup (.xlsx). Runs in the browser; the file itself is not uploaded.
export async function parseBackup(file: ArrayBuffer): Promise<ParsedBackup> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file);

  const readMe = wb.getWorksheet("Read Me");
  if (!readMe || cellValue(readMe.getCell("A1").value) !== "CycleFlow backup" || !wb.getWorksheet("Shop")) {
    throw new Error("This is not a CycleFlow backup file.");
  }
  const missing: string[] = [];
  let inMissing = false;
  readMe.eachRow((r) => {
    const a = cellValue(r.getCell(1).value);
    if (a === "Could not be included") inMissing = true;
    else if (inMissing && a) missing.push(String(a));
  });

  const tables: ParsedBackup["tables"] = [];
  for (const spec of BACKUP_TABLES) {
    if (spec.noRestore) continue;
    const ws = wb.getWorksheet(spec.sheet);
    if (!ws) continue;
    const headers: (string | null)[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { headers[i] = cellValue(c.value) === null ? null : String(cellValue(c.value)); });
    if (headers[1] === "No records yet") continue;
    const rows: Row[] = [];
    ws.eachRow((r, n) => {
      if (n === 1) return;
      const row: Row = {};
      headers.forEach((h, i) => { if (h) row[h] = cellValue(r.getCell(i).value); });
      if (Object.values(row).some((v) => v !== null)) rows.push(row);
    });
    if (rows.length > 0) tables.push({ sheet: spec.sheet, table: spec.table, rows });
  }
  return {
    shopName: String(cellValue(readMe.getCell("B2").value) ?? "Shop"),
    createdAt: String(cellValue(readMe.getCell("B3").value) ?? ""),
    tables,
    missingFromBackup: missing,
  };
}

export interface RestoreResult { counts: Record<string, number>; books_difference: number }

// Sends the rows in parts, then asks the database to put everything in place in one step.
export async function runRestore(
  supabase: SupabaseClient, orgId: string, backup: ParsedBackup, onProgress: (percent: number) => void
): Promise<RestoreResult> {
  const { data: job, error } = await supabase.rpc("start_restore", { p_organization_id: orgId });
  if (error) throw error;
  const total = backup.tables.reduce((s, t) => s + t.rows.length, 0) || 1;
  let sent = 0;
  for (const t of backup.tables) {
    for (let i = 0; i < t.rows.length; i += CHUNK) {
      const part = t.rows.slice(i, i + CHUNK);
      const { error: e } = await supabase.rpc("upload_restore_rows", { p_job_id: job, p_table: t.table, p_rows: part });
      if (e) throw e;
      sent += part.length;
      onProgress(Math.round((sent / total) * 90));
    }
  }
  const { data, error: e2 } = await supabase.rpc("finish_restore", { p_job_id: job });
  if (e2) throw e2;
  onProgress(100);
  return data as RestoreResult;
}
