import { describe, it, expect } from "vitest";
import { canAccess } from "./permissions";

describe("canAccess", () => {
  it("owner can access everything", () => {
    expect(canAccess("owner", "Settings")).toBe(true);
    expect(canAccess("owner", "Employees")).toBe(true);
  });

  it("admin can access everything", () => {
    expect(canAccess("admin", "Team")).toBe(true);
  });

  it("staff cannot access Settings", () => {
    expect(canAccess("staff", "Settings")).toBe(false);
  });

  it("staff cannot access Employees", () => {
    expect(canAccess("staff", "Employees")).toBe(false);
  });

  it("accountant can access Expenses", () => {
    expect(canAccess("accountant", "Expenses")).toBe(true);
  });

  it("mechanic cannot access Expenses", () => {
    expect(canAccess("mechanic", "Expenses")).toBe(false);
  });

  it("returns false for no role", () => {
    expect(canAccess(null, "Dashboard")).toBe(false);
  });

  it("defaults to allowed for an unlisted nav item", () => {
    expect(canAccess("staff", "SomeFutureFeature")).toBe(true);
  });
});