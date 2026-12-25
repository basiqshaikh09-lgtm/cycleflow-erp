import { describe, it, expect } from "vitest";
import { cashParts, coinsAmount, drawerTotal, formatCash, moveKind, noteCount, verdict } from "./cash-count";

describe("cash count", () => {
  it("adds up notes and coins", () => {
    expect(drawerTotal({ "500": "12", "100": "4", "20": "" }, "37.50")).toBe(6437.5);
    expect(drawerTotal({}, "")).toBe(0);
    expect(drawerTotal({ "10": "3" }, "0.10")).toBe(30.1);
  });

  it("refuses anything that is not a count", () => {
    for (const bad of ["-1", "1.5", "abc", "1e3", "9999999"]) expect(noteCount(bad)).toBeNull();
    for (const bad of ["-1", "x", "1.234"]) expect(coinsAmount(bad)).toBeNull();
    expect(drawerTotal({ "500": "1.5" }, "")).toBeNull();
    expect(drawerTotal({ "500": "1" }, "-5")).toBeNull();
  });

  it("shows paise only when needed", () => {
    expect(formatCash(9300)).toBe("₹9,300");
    expect(formatCash("9250.5")).toBe("₹9,250.50");
    expect(formatCash(-1200)).toBe("-₹1,200");
    expect(formatCash(null)).toBe("₹0");
    expect(formatCash(-0.001)).toBe("₹0");
  });

  it("says short, extra, matches or starting point", () => {
    expect(verdict(-50)).toEqual({ kind: "short", text: "Short by ₹50" });
    expect(verdict("120")).toEqual({ kind: "extra", text: "Extra ₹120" });
    expect(verdict(-0.4).kind).toBe("ok");
    expect(verdict(0).kind).toBe("ok");
    expect(verdict(null).kind).toBe("start");
  });

  it("lists only the parts that happened, in a fixed order", () => {
    expect(cashParts({ to_bank: -10000, sales: "18500", other: 0 })).toEqual([
      { key: "sales", label: "Cash sales", amount: 18500 },
      { key: "to_bank", label: "Put in the bank", amount: -10000 },
    ]);
    expect(cashParts(null)).toEqual([]);
    expect(moveKind("owner_took")).toMatchObject({ out: true });
    expect(moveKind("something_new").label).toBe("something new");
  });
});
