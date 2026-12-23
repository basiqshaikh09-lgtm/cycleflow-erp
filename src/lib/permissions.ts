export type Role = "owner" | "admin" | "manager" | "staff" | "mechanic" | "accountant";

// Maps each sidebar item to the roles allowed to see/use it.
// Owner and Admin always have full access regardless of this list.
// Staff and mechanics (employees) do not see Customers, Suppliers or Purchases (founder, 23 Dec 2026).
// They can still pick or quickly add a customer at the POS while billing.
export const NAV_ACCESS: Record<string, Role[]> = {
  Dashboard: ["owner", "admin", "manager", "staff", "mechanic", "accountant"],
  Products: ["owner", "admin", "manager", "staff", "mechanic"],
  Inventory: ["owner", "admin", "manager", "staff"],
  Sales: ["owner", "admin", "manager", "staff"],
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

export function canAccess(role: string | null, title: string): boolean {
  if (!role) return false;
  if (role === "owner" || role === "admin") return true;
  const allowed = NAV_ACCESS[title];
  if (!allowed) return true;
  return allowed.includes(role as Role);
}