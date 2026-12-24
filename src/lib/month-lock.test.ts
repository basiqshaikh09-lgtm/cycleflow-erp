import { describe, it, expect } from "vitest";
import { monthEnds, monthName } from "./month-lock";

describe("month lock dates", () => {
  it("lists finished months only, newest first", () => {
    expect(monthEnds("2026-12-24", 3)).toEqual(["2026-11-30", "2026-10-31", "2026-09-30"]);
    expect(monthEnds("2027-03-01", 2)).toEqual(["2027-02-28", "2027-01-31"]);
    expect(monthEnds("2028-03-31", 1)).toEqual(["2028-02-29"]);
    expect(monthEnds("2027-01-15", 1)).toEqual(["2026-12-31"]);
  });
  it("names a month", () => expect(monthName("2026-11-30")).toBe("November 2026"));
});
