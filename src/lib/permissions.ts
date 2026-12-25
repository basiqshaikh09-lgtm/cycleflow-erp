export type Role = "owner" | "admin" | "manager" | "staff" | "mechanic" | "accountant";

// Maps each sidebar item to the roles allowed to see/use it.
// Owner and Admin always have full access regardless of this list.
// Staff and mechanics (employees) do not see Dashboard, Customers, Suppliers or Purchases (founder, 24 Dec 2026).
// They can still pick or quickly add a customer at the POS while billing.
export const NAV_ACCESS: Record<string, Role[]> = {
  Dashboard: ["owner", "admin", "manager", "accountant"],
  Products: ["owner", "admin", "manager", "staff", "mechanic"],
  Inventory: ["owner", "admin", "manager", "staff"],
  Sales: ["owner", "admin", "manager", "staff"],
  "Close the Day": ["owner", "admin", "manager", "staff", "accountant"], // the cash count
  Customers: ["owner", "admin", "manager", "accountant"],
  Suppliers: ["owner", "admin", "manager", "accountant"],
  Purchases: ["owner", "admin", "manager", "accountant"],
  Repairs: ["owner", "admin", "manager", "staff", "mechanic"],
  Employees: ["owner", "admin", "manager"],
  Expenses: ["owner", "admin", "manager", "accountant"],
  Team: ["owner", "admin"],
  "Activity Log": ["owner", "admin", "manager"],
  Reports: ["owner", "admin", "manager", "accountant"],
  Settings: ["owner", "admin"],
};

// Product prices and details, cost prices, coupons, CSV import, warehouse names.
// The database enforces the same rule (2026-12-24-employee-limits.sql).
export function canManageCatalogue(role: string | null): boolean {
  return role === "owner" || role === "admin" || role === "manager";
}

// Where a person lands after login (or when they open a page that is not for them).
export function homePath(role: string | null): string {
  if (canAccess(role, "Dashboard")) return "/dashboard";
  return role === "mechanic" ? "/repairs" : "/sales/pos";
}

export function canAccess(role: string | null, title: string): boolean {
  if (!role) return false;
  if (role === "owner" || role === "admin") return true;
  const allowed = NAV_ACCESS[title];
  if (!allowed) return true;
  return allowed.includes(role as Role);
}