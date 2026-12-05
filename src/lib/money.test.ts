import { describe, it, expect } from "vitest";
import { roundMoney, formatMoney, splitGst, computeBillTotals, computeLineGst } from "./money";

describe("roundMoney", () => {
  it("rounds to the nearest whole unit", () => {
    expect(roundMoney(123.49)).toBe(123);
    expect(roundMoney(123.5)).toBe(124);
    expect(roundMoney(-123.5)).toBe(-124);
  });
  it("never returns negative zero", () => {
    expect(roundMoney(-0.4)).toBe(0);
  });
  it("handles floating point noise", () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0);
    expect(roundMoney(1.005 * 100)).toBe(101);
  });
});

describe("formatMoney", () => {
  it("shows whole rupees with Indian grouping", () => {
    expect(formatMoney(1250)).toBe("₹1,250");
    expect(formatMoney("1250.5")).toBe("₹1,251");
    expect(formatMoney(123456)).toBe("₹1,23,456");
  });
  it("handles empty and negative values", () => {
    expect(formatMoney(null)).toBe("₹0");
    expect(formatMoney(-500)).toBe("-₹500");
  });
});

describe("GST", () => {
  it("rounds line GST to a whole rupee", () => {
    expect(computeLineGst(1000, 18)).toBe(180);
    expect(computeLineGst(999, 5)).toBe(50);
  });
  it("splits odd GST into whole CGST and SGST", () => {
    expect(splitGst(45)).toEqual({ cgst: 22, sgst: 23 });
    expect(splitGst(46)).toEqual({ cgst: 23, sgst: 23 });
  });
});

describe("computeBillTotals", () => {
  it("adds GST on top of the amount", () => {
    const t = computeBillTotals([{ amount: 1000, gstRate: 18 }], 0);
    expect(t.tax).toBe(180);
    expect(t.total).toBe(1180);
    expect(t.roundOff).toBe(0);
  });
  it("shares the discount across mixed GST rates", () => {
    const t = computeBillTotals(
      [{ amount: 1000, gstRate: 5 }, { amount: 1000, gstRate: 18 }],
      200
    );
    expect(t.subtotal).toBe(2000);
    expect(t.tax).toBe(45 + 162);
    expect(t.total).toBe(2007);
  });
  it("flags a discount larger than the bill", () => {
    const t = computeBillTotals([{ amount: 2000, gstRate: 18 }], 3000);
    expect(t.discountTooHigh).toBe(true);
  });
  it("keeps total, GST and round-off consistent", () => {
    const t = computeBillTotals([{ amount: 999, gstRate: 5 }], 0);
    expect(t.tax).toBe(50);
    expect(t.total).toBe(1049);
  });
});