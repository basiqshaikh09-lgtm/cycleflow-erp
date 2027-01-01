import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { todayIST } from "@/lib/dates";

export default async function QuotationsPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Sales")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have access to Sales.</p>
      </div>
    );
  }

  const { data: quotations } = await supabase
    .from("sales_invoices")
    .select("id, invoice_number, total, created_at, valid_until, converted_to_invoice_id, customers(name)")
    .eq("organization_id", org.id)
    .eq("type", "quotation")
    .order("created_at", { ascending: false })
    .limit(200);

  const today = todayIST();
  const showDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });

  function status(q: any) {
    if (q.converted_to_invoice_id) return <span className="text-green-600 font-medium">Converted</span>;
    if (q.valid_until && String(q.valid_until).slice(0, 10) < today) return <span className="text-amber-600">Expired</span>;
    return <span className="text-muted-foreground">Pending</span>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <Link prefetch={false} href="/sales" className="text-xs text-brand">← Back to Sales</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">Quotations</h1>
          <p className="text-muted-foreground text-xs">Estimates for customers. Open one to convert it into a bill.</p>
        </div>
        <Link prefetch={false} href="/sales/quotations/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + New Quotation
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!quotations || quotations.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No quotations yet.</p>
        ) : (
          <>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Quote #</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Customer</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Date</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Valid until</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium text-right">Total</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Status</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {quotations.map((q: any) => (
                    <tr key={q.id} className="border-t border-border hover:bg-muted/50">
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{q.invoice_number}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{q.customers?.name ?? "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{showDate(q.created_at)}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{q.valid_until ? showDate(q.valid_until) : "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-right text-foreground">{formatMoney(q.total)}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{status(q)}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <Link prefetch={false} href={`/sales/quotations/${q.id}`} className="text-brand text-xs font-medium">View</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden divide-y divide-border">
              {quotations.map((q: any) => (
                <Link prefetch={false} key={q.id} href={`/sales/quotations/${q.id}`} className="block p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-foreground">{q.invoice_number}</span>
                    <span className="text-xs text-muted-foreground">{showDate(q.created_at)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{q.customers?.name ?? "—"}</span>
                    <span className="text-foreground font-medium">{formatMoney(q.total)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    {status(q)}
                    <span className="text-brand font-medium">View →</span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
