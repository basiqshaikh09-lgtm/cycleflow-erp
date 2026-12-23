import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function SalesDuesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone)")
    .eq("organization_id", org.id)
    .in("type", ["invoice", "opening"])
    .gt("amount_due", 0)
    .order("created_at", { ascending: false });

  const totalDue = (invoices ?? []).reduce((sum, inv) => sum + Number(inv.amount_due), 0);

  return (
    <div className="space-y-3">
      <div>
        <Link prefetch={false} href="/sales" className="text-xs text-brand">← Back to Sales</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Outstanding Dues</h1>
        <p className="text-muted-foreground text-xs">{invoices?.length ?? 0} invoice(s) with a balance — ₹{totalDue.toFixed(0)} total</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!invoices || invoices.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No outstanding dues — everything's paid up.</p>
        ) : (
          <div className="divide-y divide-border">
            {invoices.map((inv: any) => (
              <div key={inv.id} className="p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{inv.invoice_number}{inv.type === "opening" ? <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">old balance</span> : null}</p>
                  <p className="text-xs text-muted-foreground">{inv.customers?.name ?? "Walk-in"} {inv.customers?.phone ? `• ${inv.customers.phone}` : ""}</p>
                </div>
                <div className="text-right flex items-center gap-3">
                  <span className="text-red-600 font-medium text-sm">₹{inv.amount_due}</span>
                  <Link prefetch={false} href={`/sales/${inv.id}/payment`} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">
                    Record Payment
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}