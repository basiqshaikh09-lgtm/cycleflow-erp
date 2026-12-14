import { describe, it, expect } from "vitest";
import {
  roundMoney,
  formatMoney,
  splitGst,
  computeBillTotals,
  computeLineGst,
  computeInclusiveTotals,
  allocateDiscount,
} from "./money";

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

describe("GST helpers", () => {
  it("rounds line GST to a whole rupee", () => {
    expect(computeLineGst(1000, 18)).toBe(180);
    expect(computeLineGst(999, 5)).toBe(50);
  });
  it("splits GST into whole CGST and SGST", () => {
    expect(splitGst(46)).toEqual({ cgst: 23, sgst: 23 });
    expect(splitGst(45)).toEqual({ cgst: 22, sgst: 23 });
  });
});

describe("computeBillTotals (purchases, GST on top)", () => {
  it("adds GST on top of the amount", () => {
    const t = computeBillTotals([{ amount: 1000, gstRate: 18 }], 0);
    expect(t.tax).toBe(180);
    expect(t.total).toBe(1180);
  });
  it("shares the discount across mixed GST rates", () => {
    const t = computeBillTotals([{ amount: 1000, gstRate: 5 }, { amount: 1000, gstRate: 18 }], 200);
    expect(t.tax).toBe(45 + 162);
    expect(t.total).toBe(2007);
  });
  it("flags a discount larger than the bill", () => {
    expect(computeBillTotals([{ amount: 2000, gstRate: 18 }], 3000).discountTooHigh).toBe(true);
  });
});

describe("computeInclusiveTotals (sales, GST inside the price)", () => {
  it("takes GST out of an inclusive price without adding it again", () => {
    const t = computeInclusiveTotals([{ amount: 1180, gstRate: 18 }], 0);
    expect(t.tax).toBe(180);
    expect(t.taxable).toBe(1000);
    expect(t.total).toBe(1180);
  });
  it("applies the discount to the whole bill, then works out GST", () => {
    const t = computeInclusiveTotals([{ amount: 1180, gstRate: 18 }], 100);
    expect(t.total).toBe(1080);
    expect(t.tax).toBe(164);
    expect(t.taxable).toBe(916);
  });
  it("handles mixed GST rates with a discount", () => {
    const t = computeInclusiveTotals(
      [{ amount: 1050, gstRate: 5 }, { amount: 1180, gstRate: 18 }],
      230
    );
    expect(t.total).toBe(2000);
    expect(t.tax).toBe(206);
    expect(t.taxable).toBe(1794);
  });
  it("turning the remaining amount into a discount lands exactly on what was paid", () => {
    const t = computeInclusiveTotals([{ amount: 1180, gstRate: 18 }], 180);
    expect(t.total).toBe(1000);
    expect(t.tax).toBe(152);
  });
  it("always gives an even GST amount so CGST equals SGST", () => {
    const amounts = [1, 7, 99, 333, 945, 999, 1180, 2345, 9999];
    for (const amount of amounts) {
      for (const gstRate of [0, 5, 18, 40]) {
        const t = computeInclusiveTotals([{ amount, gstRate }], 0);
        expect(t.tax % 2).toBe(0);
        expect(t.taxable + t.tax).toBe(amount);
      }
    }
  });
  it("rounds an exactly odd GST amount up to the next even number", () => {
    const t = computeInclusiveTotals([{ amount: 945, gstRate: 5 }], 0);
    expect(t.tax).toBe(46);
    expect(t.taxable).toBe(899);
  });
  it("flags a discount larger than the bill", () => {
    expect(computeInclusiveTotals([{ amount: 500, gstRate: 5 }], 900).discountTooHigh).toBe(true);
  });
});

describe("allocateDiscount (sharing a bill discount over the lines)", () => {
  it("never gives a line a negative share (five Rs 100 lines, Rs 3 off)", () => {
    const shares = allocateDiscount([100, 100, 100, 100, 100], 3);
    expect(shares).toEqual([1, 1, 1, 0, 0]);
  });
  it("splits in proportion to each line", () => {
    expect(allocateDiscount([1000, 3000], 100)).toEqual([25, 75]);
  });
  it("gives the extra rupee to the biggest remainder, first line wins a tie", () => {
    expect(allocateDiscount([100, 100, 100], 1)).toEqual([1, 0, 0]);
    expect(allocateDiscount([1000000, 2000000, 3000000], 500000)).toEqual([83333, 166667, 250000]);
  });
  it("handles no discount, no lines and zero amounts", () => {
    expect(allocateDiscount([100, 200], 0)).toEqual([0, 0]);
    expect(allocateDiscount([], 50)).toEqual([]);
    expect(allocateDiscount([0, 0], 10)).toEqual([0, 0]);
  });
  it("always adds up to the discount and never goes negative or above a line (5000 random bills)", () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    for (let t = 0; t < 5000; t++) {
      const count = 1 + Math.floor(rnd() * 6);
      const amounts = Array.from({ length: count }, () => 1 + Math.floor(rnd() * 20000));
      const gross = amounts.reduce((a, b) => a + b, 0);
      const discount = Math.floor(rnd() * (gross + 1));
      const shares = allocateDiscount(amounts, discount);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(discount);
      shares.forEach((s, i) => {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(amounts[i]);
        expect(Number.isInteger(s)).toBe(true);
      });
    }
  });
  it("adds up even when prices have paise", () => {
    const shares = allocateDiscount([249.5, 249.5, 100.25], 77);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(77);
    shares.forEach((s) => expect(s).toBeGreaterThanOrEqual(0));
  });
  it("keeps the bill total right when five equal lines share a small discount", () => {
    const t = computeInclusiveTotals(Array.from({ length: 5 }, () => ({ amount: 100, gstRate: 18 })), 3);
    expect(t.total).toBe(497);
    expect(t.tax).toBe(80);
    expect(t.taxable).toBe(417);
    expect(t.taxable + t.tax + t.roundOff).toBeCloseTo(497, 9);
  });
});
