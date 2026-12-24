import { describe, it, expect } from "vitest";
import { cellValue, parseBackup } from "./restore";
import { BACKUP_TABLES } from "./backup-tables";
import { buildBackup } from "./backup";

// a stand-in for Supabase that returns the given rows for each table
function fakeSupabase(db: Record<string, Record<string, unknown>[]>) {
  return { from: (table: string) => { const q: any = { select: () => q, eq: () => q, order: () => q, range: async (a: number, b: number) => ({ data: (db[table] ?? []).slice(a, b + 1).map((r) => ({ ...r })), error: null }) }; return q; } } as any;
}

describe("cellValue", () => {
  it("reads what a person would see", () => {
    expect(cellValue(undefined)).toBeNull();
    expect(cellValue("")).toBeNull();
    expect(cellValue("00123")).toBe("00123");
    expect(cellValue({ formula: "1+1", result: 2 })).toBe(2);
    expect(cellValue({ text: "a@b.in", hyperlink: "mailto:a@b.in" })).toBe("a@b.in");
    expect(cellValue({ richText: [{ text: "Ty" }, { text: "re" }] })).toBe("Tyre");
  });
});

describe("backup and restore file", () => {
  it("reads back exactly what the backup wrote", async () => {
    const products = Array.from({ length: 1203 }, (_, i) => ({ id: `p${i}`, name: i === 0 ? '=SUM(A1) "24"' : `P${i}`, sku: "007", stock: i, purchase_price: 0.0046, active: true, brand: null, created_at: "2026-12-24T00:42:51.12345+00:00" }));
    const { buffer } = await buildBackup(fakeSupabase({ organizations: [{ id: "o", name: "Godwin" }], products }), "o", "Godwin");
    const b = await parseBackup(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer);
    expect(b.shopName).toBe("Godwin");
    expect(b.tables.map((t) => t.table)).toEqual(["organizations", "products"]);
    expect(b.tables[1].rows).toEqual(products);
    expect(b.missingFromBackup).toEqual([]);
  });
  it("refuses other files", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook(); wb.addWorksheet("Sheet1").addRow(["hello"]);
    await expect(parseBackup((await wb.xlsx.writeBuffer()) as ArrayBuffer)).rejects.toThrow("not a CycleFlow backup");
  });
  it("every sheet name is used once and fits Excel's limit", () => {
    expect(new Set(BACKUP_TABLES.map((t) => t.sheet)).size).toBe(BACKUP_TABLES.length);
    expect(BACKUP_TABLES.every((t) => t.sheet.length <= 31)).toBe(true);
  });
});
