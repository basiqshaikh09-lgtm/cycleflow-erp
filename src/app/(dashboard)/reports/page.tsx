import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";
import { canAccess } from "@/lib/permissions";
import { SHOW_CASH_COUNT } from "@/lib/features";
import ReportsCharts from "./reports-charts";

export default async function ReportsPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Reports")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Reports.</p></div>;
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  // only real bills: quotations, sales orders and opening balances are not sales
  const [invoices, invoiceItems] = await Promise.all([fetchAll<{ id: string; total: number; created_at: string }>((from, to) =>
    supabase
      .from("sales_invoices")
      .select("id, total, created_at")
      .eq("organization_id", org.id)
      .eq("type", "invoice")
      .gte("created_at", thirtyDaysAgo.toISOString())
      .order("created_at")
      .order("id")
      .range(from, to)
  ), fetchAll<any>((from, to) =>
    supabase
      .from("sales_invoice_items")
      .select("id, quantity, total, products(name), sales_invoices!inner(organization_id, type, created_at)")
      .eq("sales_invoices.organization_id", org.id)
      .eq("sales_invoices.type", "invoice")
      .gte("sales_invoices.created_at", thirtyDaysAgo.toISOString())
      .order("id")
      .range(from, to)
  )]);

  const salesByDay: Record<string, number> = {};
  for (const inv of invoices) {
    const day = new Date(inv.created_at).toLocaleDateString("en-IN", { month: "short", day: "numeric", timeZone: "Asia/Kolkata" });
    salesByDay[day] = (salesByDay[day] ?? 0) + Number(inv.total);
  }
  const salesTrend = Object.entries(salesByDay).map(([date, total]) => ({ date, total }));

  const productTotals: Record<string, number> = {};
  for (const item of invoiceItems) {
    const name = (item.products as any)?.name ?? "Unknown";
    productTotals[name] = (productTotals[name] ?? 0) + item.quantity;
  }
  const topProducts = Object.entries(productTotals).map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Reports &amp; Analytics</h1>
          <p className="text-muted-foreground text-xs">Sales performance over the last 30 days</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link prefetch={false} href="/reports/revenue" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Revenue</Link>
          <Link prefetch={false} href="/reports/profit-loss" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">P&amp;L</Link>
          <Link prefetch={false} href="/reports/trial-balance" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Trial Balance</Link>
          <Link prefetch={false} href="/reports/balance-sheet" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Balance Sheet</Link>
          <Link prefetch={false} href="/reports/cash-book" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Cash Book</Link>
          {SHOW_CASH_COUNT && <Link prefetch={false} href="/close-day/history" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Cash Counts</Link>}
          <Link prefetch={false} href="/reports/bank-reconciliation" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Bank Reconciliation</Link>
          <Link prefetch={false} href="/reports/health-score" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Health Score</Link>
          <Link prefetch={false} href="/reports/gst" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">GST</Link>
          <Link prefetch={false} href="/reports/tally-export" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Tally Export</Link>
          <Link prefetch={false} href="/reports/month-lock" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Month Lock</Link>
          <Link prefetch={false} href="/reports/accounting-issues" className="border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground">Sync Issues</Link>
        </div>
      </div>

      <ReportsCharts salesTrend={salesTrend} topProducts={topProducts} />
    </div>
  );
}