import { describe, it, expect } from "vitest";
import { buildPurchaseReturnLines, maxPurchaseReturnable, purchaseReturnValue } from "./purchase-returns";

// The same bill as the database test: 10 tyres at 100 (18%) and 4 tubes at 50.50 (5%), 10 off.
const bill = { subtotal: 1202, discount: 10, tax: 189, total: 1381 };
const items = [
  { product_id: "tyre", quantity: 10, total: 1000, tax_amount: 179, products: { name: "Tyre", sku: "TYRE" } },
  { product_id: "tube", quantity: 4, total: 202, tax_amount: 10, products: { name: "Tube", sku: "TUBE" } },
];

describe("purchase returns", () => {
  it("returning everything gives back exactly the bill total and GST", () => {
    const lines = buildPurchaseReturnLines(bill, items, {});
    const all = lines.map((l) => purchaseReturnValue(l, l.bought));
    expect(all.reduce((s, v) => s + v.total, 0)).toBe(1381);
    expect(all.reduce((s, v) => s + v.tax, 0)).toBe(189);
  });

  it("returning in parts adds up to the same as returning at once", () => {
    const base = buildPurchaseReturnLines(bill, items, {})[0];
    const first = purchaseReturnValue({ ...base, returned: 0 }, 3);
    const rest = purchaseReturnValue({ ...base, returned: 3 }, 7);
    const once = purchaseReturnValue(base, 10);
    expect(first.total + rest.total).toBe(once.total);
    expect(first.tax + rest.tax).toBe(once.tax);
  });

  it("never allows more than what is left to return", () => {
    const line = buildPurchaseReturnLines(bill, items, { tyre: 8 })[0];
    expect(maxPurchaseReturnable(line)).toBe(2);
    expect(purchaseReturnValue(line, 5)).toEqual(purchaseReturnValue(line, 2));
  });

  it("adds up lines of the same product", () => {
    const lines = buildPurchaseReturnLines(
      { subtotal: 300, discount: 0, tax: 54, total: 354 },
      [
        { product_id: "p", quantity: 1, total: 100, tax_amount: 18 },
        { product_id: "p", quantity: 2, total: 200, tax_amount: 36 },
      ],
      {}
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].bought).toBe(3);
    expect(purchaseReturnValue(lines[0], 3)).toEqual({ total: 354, tax: 54 });
  });
});
