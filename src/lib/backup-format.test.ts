import { describe, it, expect } from "vitest";
import { collectColumns, normalizeCell, formatFileSize, safeFileName } from "./backup-format";

describe("collectColumns", () => {
  it("collects every column in order of first appearance", () => {
    expect(collectColumns([{ a: 1, b: 2 }, { b: 3, c: 4 }])).toEqual(["a", "b", "c"]);
  });
  it("returns nothing for no rows", () => {
    expect(collectColumns([])).toEqual([]);
  });
});

describe("normalizeCell", () => {
  it("keeps simple values and turns objects into text", () => {
    expect(normalizeCell(null)).toBeNull();
    expect(normalizeCell(5)).toBe(5);
    expect(normalizeCell(true)).toBe(true);
    expect(normalizeCell("hi")).toBe("hi");
    expect(normalizeCell({ a: 1 })).toBe('{"a":1}');
  });
});

describe("file helpers", () => {
  it("formats sizes", () => {
    expect(formatFileSize(500)).toBe("500 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(1572864)).toBe("1.5 MB");
  });
  it("makes safe file names", () => {
    expect(safeFileName("Taj Cycles & Co.")).toBe("Taj-Cycles-Co");
    expect(safeFileName("")).toBe("shop");
    expect(safeFileName(null)).toBe("shop");
  });
});