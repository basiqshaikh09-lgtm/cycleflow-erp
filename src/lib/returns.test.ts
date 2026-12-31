import { describe, it, expect } from "vitest";
import { buildReturnLines, refundFor, maxReturnable, returnState } from "./returns";

const inclusiveInvoice = { subtotal: 2360, tax: 360, total: 2360 };

describe("returns", () => {
  it("refunds what the customer paid for an inclusive invoice", () => {
    const lines = buildReturnLines(
      inclusiveInvoice,
      [{ product_id: "p1", quantity: 2, total: 2360, tax_amount: 360, discount_amount: 0, price_mode: "inclusive" }],
      {}
    );
    expect(refundFor(lines[0], 1)).toBe(1180);
    expect(refundFor(lines[0], 2)).toBe(2360);
  });

  it("takes the bill discount into account", () => {
    const lines = buildReturnLines(
      { subtotal: 1180, tax: 165, total: 1080 },
      [{ product_id: "p1", quantity: 1, total: 1180, tax_amount: 165, discount_amount: 100, price_mode: "inclusive" }],
      {}
    );
    expect(refundFor(lines[0], 1)).toBe(1080);
  });

  it("handles old invoices where GST was added on top", () => {
    const lines = buildReturnLines(
      { subtotal: 1000, tax: 180, total: 1180 },
      [{ product_id: "p1", quantity: 1, total: 1000, tax_amount: 180, price_mode: null }],
      {}
    );
    expect(refundFor(lines[0], 1)).toBe(1180);
  });

  it("splits an uneven amount so the parts add up exactly", () => {
    const base = buildReturnLines(
      { subtotal: 1000, tax: 0, total: 1000 },
      [{ product_id: "p1", quantity: 3, total: 1000, tax_amount: 0, discount_amount: 0, price_mode: "inclusive" }],
      {}
    )[0];
    const first = refundFor({ ...base, returned: 0 }, 1);
    const second = refundFor({ ...base, returned: 1 }, 1);
    const third = refundFor({ ...base, returned: 2 }, 1);
    expect(first + second + third).toBe(1000);
  });

  it("never allows more than what is left to return", () => {
    const line = buildReturnLines(
      inclusiveInvoice,
      [{ product_id: "p1", quantity: 2, total: 2360, tax_amount: 360, discount_amount: 0, price_mode: "inclusive" }],
      { p1: 1 }
    )[0];
    expect(maxReturnable(line)).toBe(1);
    expect(refundFor(line, 5)).toBe(1180);
  });
});
describe("the Returned mark on a bill", () => {
  it("says nothing, part or all", () => {
    expect(returnState([{ quantity: 2 }], [])).toBe("none");
    expect(returnState([{ quantity: 2 }, { quantity: "1" }], [{ quantity: 2 }])).toBe("part");
    expect(returnState([{ quantity: 2 }, { quantity: "1" }], [{ quantity: 2 }, { quantity: "1" }])).toBe("all");
    expect(returnState([], [])).toBe("none");
  });
});
