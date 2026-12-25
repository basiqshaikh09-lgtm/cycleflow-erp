import {
  LayoutDashboard, Package, Boxes, ShoppingCart, Users, Truck, ClipboardList,
  Wrench, UserRound, Receipt, BarChart3, Settings, Shield, History, Wallet,
} from "lucide-react";

import { SHOW_CASH_COUNT } from "@/lib/features";

export const navigation = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Products", href: "/products", icon: Package },
  { title: "Inventory", href: "/inventory", icon: Boxes },
  { title: "Sales", href: "/sales", icon: ShoppingCart },
  ...(SHOW_CASH_COUNT ? [{ title: "Close the Day", href: "/close-day", icon: Wallet }] : []),
  { title: "Customers", href: "/customers", icon: Users },
  { title: "Suppliers", href: "/suppliers", icon: Truck },
  { title: "Purchases", href: "/purchases", icon: ClipboardList },
  { title: "Repairs", href: "/repairs", icon: Wrench },
  { title: "Employees", href: "/employees", icon: UserRound },
  { title: "Expenses", href: "/expenses", icon: Receipt },
  { title: "Team", href: "/team", icon: Shield },
  { title: "Activity Log", href: "/activity-log", icon: History },
  { title: "Reports", href: "/reports", icon: BarChart3 },
  { title: "Settings", href: "/settings", icon: Settings },
];