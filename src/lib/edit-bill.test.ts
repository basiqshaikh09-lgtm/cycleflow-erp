import { describe, it, expect } from "vitest";
import { canEditBills, collectNow, editMoney, paidAtCounter, readLine, whyNotEditable } from "./edit-bill";

describe("correcting a bill", () => {
  it("only the owner, an admin or a manager", () => {
    for (const r of ["owner", "admin", "manager"]) expect(canEditBills(r)).toBe(true);
    for (const r of ["staff", "mechanic", "accountant", null]) expect(canEditBills(r)).toBe(false);
  });

  it("works out money to give back and money still to pay", () => {
    expect(editMoney(236, 700, 0)).toEqual({ extra: 464, due: 0, paidIfNothingBack: 236 });
    expect(editMoney(472, 236, 0)).toEqual({ extra: 0, due: 236, paidIfNothingBack: 472 });
    expect(editMoney(236, 0, 600)).toEqual({ extra: 364, due: 0, paidIfNothingBack: null });
    expect(editMoney(236, 100, 136)).toEqual({ extra: 0, due: 0, paidIfNothingBack: 100 });
  });

  it("separates what was paid at the counter from later payments and money given back", () => {
    expect(paidAtCounter(300, [{ amount: "200" }])).toEqual({ paid: 100, later: 200 });
    expect(paidAtCounter(236, [{ amount: 464 }, { amount: -464 }])).toEqual({ paid: 236, later: 0 });
    expect(paidAtCounter(100.5, [])).toEqual({ paid: 100.5, later: 0 });
  });

  it("puts money taken now into the bill of today, or into a payment of today", () => {
    expect(collectNow(100, true)).toEqual({ withBill: 100, separate: 0 });
    expect(collectNow(100, false)).toEqual({ withBill: 0, separate: 100 });
    expect(collectNow(0, false)).toEqual({ withBill: 0, separate: 0 });
  });

  it("reads quantity and price safely", () => {
    expect(readLine({ quantity: "2", price: "99.5" })).toEqual({ quantity: 2, price: 99.5 });
    expect(readLine({ quantity: " 1 ", price: "0" })).toEqual({ quantity: 1, price: 0 });
    for (const bad of [{ quantity: "0", price: "1" }, { quantity: "1.5", price: "1" }, { quantity: "", price: "1" }, { quantity: "1", price: "" }, { quantity: "1", price: "-1" }, { quantity: "1", price: "1.234" }]) expect(readLine(bad)).toBeNull();
  });

  it("explains why a bill can't be corrected", () => {
    const b = { type: "invoice", hasReturn: false, writtenOff: 0, oldStyle: false, day: "2026-12-30", lockedThrough: "2026-11-30" };
    expect(whyNotEditable(b)).toBeNull();
    expect(whyNotEditable({ ...b, day: "2026-11-30" })).toContain("locked month");
    expect(whyNotEditable({ ...b, hasReturn: true })).toContain("return");
    expect(whyNotEditable({ ...b, writtenOff: 5 })).toContain("written off");
    expect(whyNotEditable({ ...b, oldStyle: true })).toContain("GST added on top");
    expect(whyNotEditable({ ...b, type: "quotation" })).toContain("Only finished bills");
  });
});
