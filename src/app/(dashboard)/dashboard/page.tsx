import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess, homePath } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { todayIST, weekStart } from "@/lib/dates";
import { toRevenueRows } from "@/lib/revenue";

export default async function DashboardPage() {
  const { supabase, org, role } = await getCurrentOrg();
  // employees go straight to their work page (login, the home address and the shop switcher all come here)
  if (!canAccess(role, "Dashboard")) redirect(homePath(role));

  const today = todayIST();
  const monday = weekStart(today);
  const [statsResult, week, { data: recentInvoices }, { data: activeRepairs }] = await Promise.all([
    supabase.rpc("get_dashboard_stats", { p_organization_id: org.id }),
    supabase.rpc("get_revenue", { p_organization_id: org.id, p_by: "day", p_from: monday }),
    supabase
      .from("sales_invoices")
      .select("id, invoice_number, total, created_at")
      .eq("organization_id", org.id)
      .eq("type", "invoice")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("repair_tickets")
      .select("id, problem, status, customers(name)")
      .eq("organization_id", org.id)
      .not("status", "in", "(delivered,cancelled)")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const s: any = statsResult.data ?? {};
  const days = toRevenueRows(week.data); // this week, day by day
  const lowStock: { name: string; stock: number; min_stock: number }[] = s.low_stock ?? [];
  const top = s.top_product as { name: string; qty: number } | null | undefined;

  const cards: { label: string; value: string | number; hint?: string; href?: string }[] = [
    { label: "Today's Sales", value: formatMoney(week.error ? s.todays_sales ?? 0 : days.find((d) => d.start === today)?.kept ?? 0) },
    {
      label: "This Week's Revenue",
      value: week.error ? "—" : formatMoney(days.reduce((x, d) => x + d.revenue, 0)),
      hint: "Since Monday, with GST",
      href: "/reports/revenue",
    },
    { label: "Today's Orders", value: s.todays_orders ?? 0 },
    { label: "Inventory Value", value: formatMoney(s.inventory_value ?? 0) },
    { label: "Pending Repairs", value: s.pending_repairs ?? 0 },
    { label: "Low Stock Items", value: s.low_stock_count ?? 0 },
    { label: "Customers", value: s.customers_count ?? 0 },
    { label: "Suppliers", value: s.suppliers_count ?? 0 },
    { label: "Customer Dues", value: formatMoney(s.customer_dues ?? 0) },
    { label: "Supplier Dues", value: formatMoney(s.supplier_dues ?? 0) },
    { label: "Top Product (30d)", value: top ? `${top.name} (${top.qty})` : "—" },
  ];

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground text-xs mt-0.5">Welcome back to {org.name}</p>
      </div>

      {(statsResult.error || week.error) && (
        <div className="bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 rounded-lg p-3 text-xs">
          Some dashboard totals are unavailable. Run the latest database update and reload.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {cards.map((card) => (
          <div key={card.label} className="relative bg-card border border-border rounded-lg p-3 min-w-0">
            <p className="text-[11px] text-muted-foreground truncate">{card.href ? <Link prefetch={false} href={card.href} className="after:absolute after:inset-0">{card.label}</Link> : card.label}</p>
            <p className="text-base font-bold mt-0.5 break-words leading-tight text-foreground">{card.value}</p>
            {card.hint && <p className="text-[10px] text-muted-foreground mt-0.5">{card.hint}</p>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border">
            <h2 className="font-semibold text-xs text-foreground">Recent Orders</h2>
            <Link prefetch={false} href="/sales" className="text-xs text-brand">View all</Link>
          </div>
          {!recentInvoices || recentInvoices.length === 0 ? (
            <p className="p-4 text-muted-foreground text-xs">No sales yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {recentInvoices.map((inv) => (
                <div key={inv.id} className="p-3 flex justify-between text-xs text-foreground">
                  <span>{inv.invoice_number} • {new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                  <span className="font-medium">{formatMoney(inv.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border">
            <h2 className="font-semibold text-xs text-foreground">Pending Repairs</h2>
            <Link prefetch={false} href="/repairs" className="text-xs text-brand">View all</Link>
          </div>
          {!activeRepairs || activeRepairs.length === 0 ? (
            <p className="p-4 text-muted-foreground text-xs">No active repairs.</p>
          ) : (
            <div className="divide-y divide-border">
              {activeRepairs.map((r: any) => (
                <div key={r.id} className="p-3 flex justify-between text-xs gap-2 text-foreground">
                  <span className="truncate">{r.customers?.name} — {r.problem}</span>
                  <span className="capitalize text-muted-foreground whitespace-nowrap">{String(r.status).replace(/_/g, " ")}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-border">
          <h2 className="font-semibold text-xs text-foreground">Low Stock Alerts</h2>
        </div>
        {lowStock.length === 0 ? (
          <p className="p-4 text-muted-foreground text-xs">All products are above minimum stock.</p>
        ) : (
          <div className="divide-y divide-border">
            {lowStock.map((p) => (
              <div key={p.name} className="p-3 flex justify-between text-xs text-foreground">
                <span>{p.name}</span>
                <span className="text-red-600 font-medium">{p.stock} left (min {p.min_stock})</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}