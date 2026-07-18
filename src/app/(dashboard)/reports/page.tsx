import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import ReportsCharts from "./reports-charts";

export default async function ReportsPage() {
  const { supabase, org } = await getCurrentOrg();

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("total, created_at")
    .eq("organization_id", org.id)
    .gte("created_at", thirtyDaysAgo.toISOString())
    .order("created_at");

  const { data: invoiceItems } = await supabase
    .from("sales_invoice_items")
    .select("quantity, total, products(name)")
    .eq("products.organization_id", org.id);

  // Group sales by day for the trend chart
  const salesByDay: Record<string, number> = {};
  for (const inv of invoices ?? []) {
    const day = new Date(inv.created_at).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    });
    salesByDay[day] = (salesByDay[day] ?? 0) + Number(inv.total);
  }
  const salesTrend = Object.entries(salesByDay).map(([date, total]) => ({
    date,
    total,
  }));

  // Group by product for top-sellers chart
  const productTotals: Record<string, number> = {};
  for (const item of invoiceItems ?? []) {
    const name = (item.products as any)?.name ?? "Unknown";
    productTotals[name] = (productTotals[name] ?? 0) + item.quantity;
  }
  const topProducts = Object.entries(productTotals)
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Reports & Analytics</h1>
          <p className="text-slate-500">Sales performance over the last 30 days.</p>
        </div>
        <Link
          href="/reports/profit-loss"
          className="border rounded-lg px-4 py-2 text-sm font-medium"
        >
          View Profit &amp; Loss
        </Link>
      </div>

      <ReportsCharts salesTrend={salesTrend} topProducts={topProducts} />
    </div>
  );
}