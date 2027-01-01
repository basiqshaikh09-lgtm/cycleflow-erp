import { describe, it, expect } from "vitest";
import { addDays, weekStart } from "./dates";
import { periodEnd, periodName, toDay, toPeriod, toRevenueRows } from "./revenue";

describe("revenue periods", () => {
  it("weeks start on Monday, also over a new year", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart("2027-01-04")).toBe("2027-01-04");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("knows the last day", () => {
    expect(periodEnd("day", "2027-01-01")).toBe("2027-01-01");
    expect(periodEnd("week", "2026-12-28")).toBe("2027-01-03");
    expect(periodEnd("month", "2026-12-01")).toBe("2026-12-31");
    expect(periodEnd("month", "2027-02-01")).toBe("2027-02-28");
    expect(periodEnd("year", "2026-04-01")).toBe("2027-03-31");
  });
  it("names them", () => {
    expect(periodName("week", "2026-12-28")).toMatch(/^28 Dec to 3 Jan,? 2027$/);
    expect(periodName("month", "2026-12-01")).toMatch(/December,? 2026/);
    expect(periodName("year", "2026-04-01")).toBe("April 2026 to March 2027");
  });
  it("reads the address and the answer safely", () => {
    expect(toPeriod("month")).toBe("month");
    expect(toPeriod("x")).toBe("week");
    expect(toDay("2027-01-01")).toBe("2027-01-01");
    for (const bad of [undefined, "", "2027-02-31", "1/1/2027", "2027-13-01"]) expect(toDay(bad)).toBeNull();
    expect(toRevenueRows(null)).toEqual([]);
    expect(toRevenueRows([{ start: "2027-01-01", bills: 1, sales: "118", returns: 0, let_off: "18", revenue: "100", kept: 100 }, null])).toEqual([{ start: "2027-01-01", bills: 1, sales: 118, returns: 0, letOff: 18, revenue: 100, kept: 100 }]);
  });
});
