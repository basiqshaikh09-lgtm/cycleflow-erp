import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function PurchasesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("purchase_invoices")
    .select("*, suppliers(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Purchases</h1>
          <p className="text-muted-foreground text-xs">All stock purchases from suppliers</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/purchases/orders" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Purchase Orders</Link>
          <Link href="/purchases/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">+ New Purchase</Link>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!invoices || invoices.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No purchases yet. Click "New Purchase" to record your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Invoice #</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Supplier</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Date</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Total</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Paid</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Due</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{inv.invoice_number}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{inv.suppliers?.name ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(inv.created_at).toLocaleDateString()}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-foreground">₹{inv.total}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">₹{inv.amount_paid}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {inv.amount_due > 0 ? <span className="text-red-600 font-medium">₹{inv.amount_due}</span> : <span className="text-foreground">₹0</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}