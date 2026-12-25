import { describe, it, expect } from "vitest";
import { canAccess, homePath } from "./permissions";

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

  it("employees do not see the dashboard, customers, suppliers or purchases", () => {
    for (const role of ["staff", "mechanic"]) {
      for (const page of ["Dashboard", "Customers", "Suppliers", "Purchases", "Activity Log", "Employees"]) {
        expect(canAccess(role, page)).toBe(false);
      }
    }
  });

  it("everyone lands on a page they are allowed to open", () => {
    expect(homePath("owner")).toBe("/dashboard");
    expect(homePath("accountant")).toBe("/dashboard");
    expect(homePath("staff")).toBe("/sales/pos");
    expect(canAccess("staff", "Sales")).toBe(true);
    expect(homePath("mechanic")).toBe("/repairs");
    expect(canAccess("mechanic", "Repairs")).toBe(true);
  });

  it("everyone except the mechanic can count the cash", () => {
    for (const role of ["owner", "admin", "manager", "staff", "accountant"]) expect(canAccess(role, "Close the Day")).toBe(true);
    expect(canAccess("mechanic", "Close the Day")).toBe(false);
  });

  it("defaults to allowed for an unlisted nav item", () => {
    expect(canAccess("staff", "SomeFutureFeature")).toBe(true);
  });
});