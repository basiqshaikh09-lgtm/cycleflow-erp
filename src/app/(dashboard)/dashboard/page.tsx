import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function DashboardPage() {
  const { supabase, org } = await getCurrentOrg();

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    { data: todaysInvoices },
    { data: allInvoices },
    { data: products },
    { data: activeRepairs },
    { data: customers },
    { data: suppliers },
    { data: invoiceItems },
  ] = await Promise.all([
    supabase.from("sales_invoices").select("total").eq("organization_id", org.id).gte("created_at", todayStart.toISOString()),
    supabase.from("sales_invoices").select("id, total, created_at").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("products").select("id, name, stock, min_stock, purchase_price").eq("organization_id", org.id),
    supabase.from("repair_tickets").select("id, problem, status, customers(name)").eq("organization_id", org.id).not("status", "in", "(delivered,cancelled)").order("created_at", { ascending: false }).limit(5),
    supabase.from("customers").select("id, pending_amount").eq("organization_id", org.id),
    supabase.from("suppliers").select("id, outstanding_amount").eq("organization_id", org.id),
    supabase.from("sales_invoice_items").select("product_id, quantity, products(name)").eq("products.organization_id", org.id),
  ]);

  const todaysSales = (todaysInvoices ?? []).reduce((sum, inv) => sum + Number(inv.total), 0);
  const totalRevenue = (allInvoices ?? []).reduce((sum, inv) => sum + Number(inv.total), 0);
  const todaysOrders = (todaysInvoices ?? []).length;

  const inventoryValue = (products ?? []).reduce((sum, p) => sum + p.stock * Number(p.purchase_price), 0);
  const lowStockItems = (products ?? []).filter((p) => p.stock <= p.min_stock);

  const outstandingFromCustomers = (customers ?? []).reduce((sum, c) => sum + Number(c.pending_amount ?? 0), 0);
  const outstandingToSuppliers = (suppliers ?? []).reduce((sum, s) => sum + Number(s.outstanding_amount ?? 0), 0);

  const productSales: Record<string, { name: string; qty: number }> = {};
  for (const item of invoiceItems ?? []) {
    if (!item.product_id) continue;
    const name = (item.products as any)?.name ?? "Unknown";
    if (!productSales[item.product_id]) productSales[item.product_id] = { name, qty: 0 };
    productSales[item.product_id].qty += item.quantity;
  }
  const topProduct = Object.values(productSales).sort((a, b) => b.qty - a.qty)[0];

  const cards = [
    { label: "Today's Sales", value: `₹${todaysSales.toFixed(2)}` },
    { label: "Total Revenue", value: `₹${totalRevenue.toFixed(2)}` },
    { label: "Today's Orders", value: todaysOrders },
    { label: "Inventory Value", value: `₹${inventoryValue.toFixed(2)}` },
    { label: "Pending Repairs", value: activeRepairs?.length ?? 0 },
    { label: "Low Stock Items", value: lowStockItems.length },
    { label: "Customers", value: customers?.length ?? 0 },
    { label: "Suppliers", value: suppliers?.length ?? 0 },
    { label: "Customer Dues", value: `₹${outstandingFromCustomers.toFixed(2)}` },
    { label: "Supplier Dues", value: `₹${outstandingToSuppliers.toFixed(2)}` },
    { label: "Top Selling Product", value: topProduct ? `${topProduct.name} (${topProduct.qty})` : "—" },
  ];

  return (
    <div className="space-y-6 md:space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground mt-1 md:mt-2 text-sm md:text-base">Welcome back to {org.name}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {cards.map((card) => (
          <div key={card.label} className="bg-card border border-border rounded-xl md:rounded-2xl p-3 md:p-5 min-w-0">
            <p className="text-xs md:text-sm text-muted-foreground truncate">{card.label}</p>
            <p className="text-lg md:text-2xl font-bold mt-1 break-words leading-tight text-foreground">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <div className="bg-card border border-border rounded-xl md:rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="font-semibold text-foreground">Recent Orders</h2>
            <Link href="/sales" className="text-sm text-blue-600">View all</Link>
          </div>
          {!allInvoices || allInvoices.length === 0 ? (
            <p className="p-6 text-muted-foreground text-sm">No sales yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {allInvoices.map((inv) => (
                <div key={inv.id} className="p-4 flex justify-between text-sm text-foreground">
                  <span>{new Date(inv.created_at).toLocaleDateString()}</span>
                  <span className="font-medium">₹{inv.total}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl md:rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="font-semibold text-foreground">Pending Repairs</h2>
            <Link href="/repairs" className="text-sm text-blue-600">View all</Link>
          </div>
          {!activeRepairs || activeRepairs.length === 0 ? (
            <p className="p-6 text-muted-foreground text-sm">No active repairs.</p>
          ) : (
            <div className="divide-y divide-border">
              {activeRepairs.map((r: any) => (
                <div key={r.id} className="p-4 flex justify-between text-sm gap-2 text-foreground">
                  <span className="truncate">{r.customers?.name} — {r.problem}</span>
                  <span className="capitalize text-muted-foreground whitespace-nowrap">{r.status.replace(/_/g, " ")}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl md:rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-border">
          <h2 className="font-semibold text-foreground">Low Stock Alerts</h2>
        </div>
        {lowStockItems.length === 0 ? (
          <p className="p-6 text-muted-foreground text-sm">All products are above minimum stock.</p>
        ) : (
          <div className="divide-y divide-border">
            {lowStockItems.slice(0, 5).map((p) => (
              <div key={p.id} className="p-4 flex justify-between text-sm text-foreground">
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