import { getCurrentOrg } from "@/lib/get-current-org";

export default async function GSTReportPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const { supabase, org } = await getCurrentOrg();
  const params = await searchParams;

  const now = new Date();
  const month = params.month ? Number(params.month) : now.getMonth() + 1;
  const year = params.year ? Number(params.year) : now.getFullYear();

  const startDate = new Date(year, month - 1, 1).toISOString();
  const endDate = new Date(year, month, 1).toISOString();

  const { data: salesInvoices } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, gst)")
    .eq("organization_id", org.id)
    .eq("type", "invoice")
    .gte("created_at", startDate)
    .lt("created_at", endDate);

  const { data: purchaseInvoices } = await supabase
    .from("purchase_invoices")
    .select("*, suppliers(name, gst)")
    .eq("organization_id", org.id)
    .gte("created_at", startDate)
    .lt("created_at", endDate);

  const { data: allItems } = await supabase
    .from("sales_invoice_items")
    .select("quantity, total, products(hsn, name)")
    .in("invoice_id", (salesInvoices ?? []).map((i) => i.id));

  const invoices = salesInvoices ?? [];
  const b2b = invoices.filter((inv) => inv.customers?.gst);
  const b2c = invoices.filter((inv) => !inv.customers?.gst);

  const b2cTaxable = b2c.reduce((sum, inv) => sum + Number(inv.subtotal) - Number(inv.discount), 0);
  const b2cTax = b2c.reduce((sum, inv) => sum + Number(inv.tax), 0);

  const hsnSummary: Record<string, { qty: number; taxable: number; hsn: string }> = {};
  for (const item of allItems ?? []) {
    const hsn = (item.products as any)?.hsn ?? "N/A";
    if (!hsnSummary[hsn]) hsnSummary[hsn] = { qty: 0, taxable: 0, hsn };
    hsnSummary[hsn].qty += item.quantity;
    hsnSummary[hsn].taxable += Number(item.total);
  }

  const purchases = purchaseInvoices ?? [];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  return (
    <div className="max-w-3xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">GST Summary Reports</h1>
        <p className="text-muted-foreground text-xs">Reference summary for {months[month - 1]} {year} — use alongside your CA for actual GSTR filing</p>
      </div>

      <form className="flex gap-2">
        <select name="month" defaultValue={month} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs">
          {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select name="year" defaultValue={year} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs">
          {[year - 1, year, year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <button type="submit" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">View</button>
      </form>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-2 text-xs text-foreground">GSTR-1 — Outward Supplies (Sales)</h2>
        <p className="text-xs font-medium mb-1.5 text-foreground">B2B Invoices (customer has GSTIN)</p>
        {b2b.length === 0 ? (
          <p className="text-muted-foreground text-xs mb-3">No B2B invoices this period.</p>
        ) : (
          <div className="overflow-x-auto mb-3">
            <table className="w-full text-[11px]">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-1.5 text-foreground">Invoice #</th>
                  <th className="p-1.5 text-foreground">Customer</th>
                  <th className="p-1.5 text-foreground">GSTIN</th>
                  <th className="p-1.5 text-right text-foreground">Taxable</th>
                  <th className="p-1.5 text-right text-foreground">Tax</th>
                </tr>
              </thead>
              <tbody>
                {b2b.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-1.5 text-muted-foreground">{inv.invoice_number}</td>
                    <td className="p-1.5 text-muted-foreground">{inv.customers?.name}</td>
                    <td className="p-1.5 text-muted-foreground">{inv.customers?.gst}</td>
                    <td className="p-1.5 text-right text-foreground">₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(2)}</td>
                    <td className="p-1.5 text-right text-foreground">₹{Number(inv.tax).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs font-medium mb-1.5 text-foreground">B2C Aggregate (no GSTIN)</p>
        <div className="text-xs flex justify-between border-t border-border pt-1.5"><span className="text-muted-foreground">Taxable Value</span><span className="text-foreground">₹{b2cTaxable.toFixed(2)}</span></div>
        <div className="text-xs flex justify-between"><span className="text-muted-foreground">Total Tax</span><span className="text-foreground">₹{b2cTax.toFixed(2)}</span></div>
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-2 text-xs text-foreground">HSN-wise Summary</h2>
        {Object.keys(hsnSummary).length === 0 ? (
          <p className="text-muted-foreground text-xs">No sales this period.</p>
        ) : (
          <table className="w-full text-[11px]">
            <thead className="bg-muted text-left">
              <tr><th className="p-1.5 text-foreground">HSN Code</th><th className="p-1.5 text-foreground">Quantity</th><th className="p-1.5 text-right text-foreground">Taxable Value</th></tr>
            </thead>
            <tbody>
              {Object.values(hsnSummary).map((h) => (
                <tr key={h.hsn} className="border-t border-border">
                  <td className="p-1.5 text-muted-foreground">{h.hsn}</td>
                  <td className="p-1.5 text-muted-foreground">{h.qty}</td>
                  <td className="p-1.5 text-right text-foreground">₹{h.taxable.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-2 text-xs text-foreground">GSTR-2 — Inward Supplies (Purchases)</h2>
        {purchases.length === 0 ? (
          <p className="text-muted-foreground text-xs">No purchases this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-1.5 text-foreground">Invoice #</th>
                  <th className="p-1.5 text-foreground">Supplier</th>
                  <th className="p-1.5 text-foreground">GSTIN</th>
                  <th className="p-1.5 text-right text-foreground">Taxable</th>
                  <th className="p-1.5 text-right text-foreground">Tax</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-1.5 text-muted-foreground">{inv.invoice_number}</td>
                    <td className="p-1.5 text-muted-foreground">{inv.suppliers?.name}</td>
                    <td className="p-1.5 text-muted-foreground">{inv.suppliers?.gst ?? "—"}</td>
                    <td className="p-1.5 text-right text-foreground">₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(2)}</td>
                    <td className="p-1.5 text-right text-foreground">₹{Number(inv.tax).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-muted-foreground">
        This is a reference summary generated from your own transaction data — it is not a submission to the GST portal.
      </p>
    </div>
  );
}