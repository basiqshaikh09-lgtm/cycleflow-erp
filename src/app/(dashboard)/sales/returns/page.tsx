import { getCurrentOrg } from "@/lib/get-current-org";

export default async function ReturnsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: creditNotes } = await supabase
    .from("credit_notes")
    .select("*, customers(name), sales_invoices(invoice_number)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Returns & Credit Notes</h1>
        <p className="text-muted-foreground text-sm">All processed returns.</p>
      </div>

      <div className="rounded-2xl border bg-card">
        {!creditNotes || creditNotes.length === 0 ? (
          <p className="text-foreground p-8">No returns yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Credit Note #</th>
                  <th className="p-4 whitespace-nowrap">Original Invoice</th>
                  <th className="p-4 whitespace-nowrap">Customer</th>
                  <th className="p-4 whitespace-nowrap">Reason</th>
                  <th className="p-4 whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody>
                {creditNotes.map((cn: any) => (
                  <tr key={cn.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{cn.credit_note_number}</td>
                    <td className="p-4 whitespace-nowrap">{cn.sales_invoices?.invoice_number ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{cn.customers?.name ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{cn.reason ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">₹{cn.total}</td>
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