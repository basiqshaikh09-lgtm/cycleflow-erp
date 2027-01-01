import { describe, it, expect } from "vitest";
import { autoPrice, guessMapping, readGst, readNumber } from "./product-import";
import { toPage } from "./page-number";

describe("importing products", () => {
  it("understands our own template and export", () => {
    const own = ["name", "sku", "barcode", "category", "brand", "purchase_price", "selling_price", "mrp", "stock", "min_stock", "gst_rate"];
    expect(guessMapping(own)).toEqual(Object.fromEntries(own.map((h) => [h, h])));
  });
  it("never uses the purchase price as the selling price", () => {
    expect(guessMapping(["Item Name", "Code", "Purchase Price"])).toEqual({ name: "Item Name", sku: "Code", purchase_price: "Purchase Price" });
    expect(guessMapping(["Item", "SKU", "Cost Price (Rs)", "Price (Rs)", "GST Rate %", "Min Stock Level", "Stock Qty"])).toEqual({ name: "Item", sku: "SKU", purchase_price: "Cost Price (Rs)", selling_price: "Price (Rs)", gst_rate: "GST Rate %", min_stock: "Min Stock Level", stock: "Stock Qty" });
  });
  it("reads prices the way people write them", () => {
    expect(readNumber("1,200")).toBe(1200);
    expect(readNumber(" ₹ 1,20,000.50 ")).toBe(120000.5);
    expect(readNumber("Rs. 99/-")).toBe(99);
    expect(readNumber("")).toBeNull();
    expect(readNumber(undefined)).toBeNull();
    expect(readNumber("0")).toBe(0);
    expect(readNumber("-5")).toBe(-5);
    for (const bad of ["abc", "12a", "1.2.3", "call"]) expect(readNumber(bad)).toBeNaN();
  });
  it("never guesses a GST rate", () => {
    for (const [cell, rate] of [["0", 0], ["5%", 5], [" 18 % ", 18], ["18.00", 18], ["GST 40%", 40], [5, 5]] as const) expect(readGst(cell).rate).toBe(rate);
    for (const cell of ["12", "12%", "28", "3", "0.18", "", "  ", undefined, "exempt", "-5"]) expect(readGst(cell).rate).toBeNull();
    expect(readGst("12.0 %").written).toBe("12");
    expect(readGst("").written).toBe("");
  });
  it("prices from cost, markup and the chosen rate", () => {
    expect(autoPrice(7000, 30, 5)).toBe(9555);
    expect(autoPrice(100, 0, 0)).toBe(100);
  });
  it("reads page numbers safely", () => {
    expect([undefined, "3", "abc", "-2", "0", "1.9"].map(toPage)).toEqual([1, 3, 1, 1, 1, 1]);
  });
});
