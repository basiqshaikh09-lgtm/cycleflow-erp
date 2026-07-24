import {
  LayoutDashboard, Package, Boxes, ShoppingCart, Users, Truck, ClipboardList,
  Wrench, UserRound, Receipt, BarChart3, Settings, Shield, History, Sparkles, Heart,
} from "lucide-react";

export const navigation = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Products", href: "/products", icon: Package },
  { title: "Inventory", href: "/inventory", icon: Boxes },
  { title: "Sales", href: "/sales", icon: ShoppingCart },
  { title: "Customers", href: "/customers", icon: Users },
  { title: "Suppliers", href: "/suppliers", icon: Truck },
  { title: "Purchases", href: "/purchases", icon: ClipboardList },
  { title: "Repairs", href: "/repairs", icon: Wrench },
  { title: "Employees", href: "/employees", icon: UserRound },
  { title: "Expenses", href: "/expenses", icon: Receipt },
  { title: "Loyalty", href: "/crm/loyalty", icon: Heart },
  { title: "Ask CycleFlow", href: "/assistant", icon: Sparkles },
  { title: "Team", href: "/team", icon: Shield },
  { title: "Activity Log", href: "/activity-log", icon: History },
  { title: "Reports", href: "/reports", icon: BarChart3 },
  { title: "Settings", href: "/settings", icon: Settings },
];