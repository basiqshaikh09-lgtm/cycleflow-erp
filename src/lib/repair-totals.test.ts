import { describe, it, expect } from "vitest";
import { repairTotals, startingPartPrice } from "./repair-totals";

describe("repairTotals", () => {
  it("new ticket: GST is inside the price", () => {
    const t = repairTotals({ labor_cost: 118, actual_cost: 472, discount: 90, tax_amount: 76, price_mode: "inclusive" });
    expect(t.gross).toBe(590);
    expect(t.total).toBe(500);
  });
  it("old ticket: GST is added on top", () => {
    expect(repairTotals({ labor_cost: 100, actual_cost: 200, discount: 0, tax_amount: 54, price_mode: "exclusive" }).total).toBe(354);
    expect(repairTotals({ labor_cost: 100, actual_cost: 200, tax_amount: 54 }).total).toBe(354);
  });
});

describe("startingPartPrice", () => {
  it("uses the selling price on a new ticket", () => expect(startingPartPrice(236, true, 18)).toBe(236));
  it("takes GST out on an old ticket so the customer still pays the selling price", () => expect(startingPartPrice(236, false, 18)).toBe(200));
  it("handles a missing price", () => expect(startingPartPrice(Number(null), true, 18)).toBe(0));
});
