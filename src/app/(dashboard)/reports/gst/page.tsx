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

  const startDate = new Date(Date.UTC(year, month - 1, 1) - 19800000).toISOString();
  const endDate = new Date(Date.UTC(year, month, 1) - 19800000).toISOString();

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

  const intraState = invoices.filter((inv) => !inv.is_inter_state);
  const interState = invoices.filter((inv) => inv.is_inter_state);
  const intraTaxable = intraState.reduce((sum, inv) => sum + Number(inv.subtotal) - Number(inv.discount), 0);
  const intraTax = intraState.reduce((sum, inv) => sum + Number(inv.tax), 0);
  const interTaxable = interState.reduce((sum, inv) => sum + Number(inv.subtotal) - Number(inv.discount), 0);
  const interTax = interState.reduce((sum, inv) => sum + Number(inv.tax), 0);

  const hsnSummary: Record<string, { qty: number; taxable: number; hsn: string }> = {};
  for (const item of allItems ?? []) {
    const hsn = (item.products as any)?.hsn ?? "N/A";
    if (!hsnSummary[hsn]) hsnSummary[hsn] = { qty: 0, taxable: 0, hsn };
    hsnSummary[hsn].qty += item.quantity;
    hsnSummary[hsn].taxable += Number(item.total);
  }

  const purchases = purchaseInvoices ?? [];
  const purchasesIntra = purchases.filter((inv: any) => !inv.is_inter_state);
  const purchasesInter = purchases.filter((inv: any) => inv.is_inter_state);
  const purchaseIntraTax = purchasesIntra.reduce((sum, inv) => sum + Number(inv.tax), 0);
  const purchaseInterTax = purchasesInter.reduce((sum, inv) => sum + Number(inv.tax), 0);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">GST Summary Reports</h1>
        <p className="text-muted-foreground text-sm">
          Reference summary for {months[month - 1]} {year} — use alongside your CA for actual GSTR filing.
        </p>
      </div>

      <form className="flex gap-3">
        <select name="month" defaultValue={month} className="border border-border bg-background text-foreground rounded-lg p-2 text-sm">
          {months.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <select name="year" defaultValue={year} className="border border-border bg-background text-foreground rounded-lg p-2 text-sm">
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button type="submit" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-foreground">
          View
        </button>
      </form>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="font-semibold mb-3 text-foreground">Sales Tax Type Summary (CGST+SGST vs IGST)</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="border border-border rounded-xl p-3">
            <p className="text-muted-foreground text-xs mb-1">Intra-state (CGST + SGST)</p>
            <p className="text-foreground">Taxable: ₹{intraTaxable.toFixed(0)}</p>
            <p className="text-foreground">Tax: ₹{intraTax.toFixed(0)}</p>
          </div>
          <div className="border border-border rounded-xl p-3">
            <p className="text-muted-foreground text-xs mb-1">Inter-state (IGST)</p>
            <p className="text-foreground">Taxable: ₹{interTaxable.toFixed(0)}</p>
            <p className="text-foreground">Tax: ₹{interTax.toFixed(0)}</p>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="font-semibold mb-3 text-foreground">GSTR-1 — Outward Supplies (Sales)</h2>

        <p className="text-sm font-medium mb-2 text-foreground">B2B Invoices (customer has GSTIN)</p>
        {b2b.length === 0 ? (
          <p className="text-muted-foreground text-sm mb-4">No B2B invoices this period.</p>
        ) : (
          <div className="overflow-x-auto mb-4">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-2 text-foreground">Invoice #</th>
                  <th className="p-2 text-foreground">Customer</th>
                  <th className="p-2 text-foreground">GSTIN</th>
                  <th className="p-2 text-foreground">Type</th>
                  <th className="p-2 text-right text-foreground">Taxable Value</th>
                  <th className="p-2 text-right text-foreground">Tax</th>
                </tr>
              </thead>
              <tbody>
                {b2b.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground">{inv.invoice_number}</td>
                    <td className="p-2 text-muted-foreground">{inv.customers?.name}</td>
                    <td className="p-2 text-muted-foreground">{inv.customers?.gst}</td>
                    <td className="p-2 text-muted-foreground">{inv.is_inter_state ? "IGST" : "CGST+SGST"}</td>
                    <td className="p-2 text-right text-foreground">
                      ₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(0)}
                    </td>
                    <td className="p-2 text-right text-foreground">₹{Number(inv.tax).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-sm font-medium mb-2 text-foreground">B2C Aggregate (no GSTIN)</p>
        <div className="text-sm flex justify-between border-t border-border pt-2">
          <span className="text-muted-foreground">Taxable Value</span>
          <span className="text-foreground">₹{b2cTaxable.toFixed(0)}</span>
        </div>
        <div className="text-sm flex justify-between">
          <span className="text-muted-foreground">Total Tax</span>
          <span className="text-foreground">₹{b2cTax.toFixed(0)}</span>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="font-semibold mb-3 text-foreground">HSN-wise Summary</h2>
        {Object.keys(hsnSummary).length === 0 ? (
          <p className="text-muted-foreground text-sm">No sales this period.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-2 text-foreground">HSN Code</th>
                <th className="p-2 text-foreground">Quantity</th>
                <th className="p-2 text-right text-foreground">Taxable Value</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(hsnSummary).map((h) => (
                <tr key={h.hsn} className="border-t border-border">
                  <td className="p-2 text-muted-foreground">{h.hsn}</td>
                  <td className="p-2 text-muted-foreground">{h.qty}</td>
                  <td className="p-2 text-right text-foreground">₹{h.taxable.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="font-semibold mb-3 text-foreground">GSTR-2 — Inward Supplies (Purchases)</h2>

        <div className="grid grid-cols-2 gap-4 text-sm mb-4">
          <div className="border border-border rounded-xl p-3">
            <p className="text-muted-foreground text-xs mb-1">Intra-state Input Tax (CGST+SGST)</p>
            <p className="text-foreground">₹{purchaseIntraTax.toFixed(0)}</p>
          </div>
          <div className="border border-border rounded-xl p-3">
            <p className="text-muted-foreground text-xs mb-1">Inter-state Input Tax (IGST)</p>
            <p className="text-foreground">₹{purchaseInterTax.toFixed(0)}</p>
          </div>
        </div>

        {purchases.length === 0 ? (
          <p className="text-muted-foreground text-sm">No purchases this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-2 text-foreground">Invoice #</th>
                  <th className="p-2 text-foreground">Supplier</th>
                  <th className="p-2 text-foreground">GSTIN</th>
                  <th className="p-2 text-foreground">Type</th>
                  <th className="p-2 text-right text-foreground">Taxable Value</th>
                  <th className="p-2 text-right text-foreground">Tax</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground">{inv.invoice_number}</td>
                    <td className="p-2 text-muted-foreground">{inv.suppliers?.name}</td>
                    <td className="p-2 text-muted-foreground">{inv.suppliers?.gst ?? "—"}</td>
                    <td className="p-2 text-muted-foreground">{inv.is_inter_state ? "IGST" : "CGST+SGST"}</td>
                    <td className="p-2 text-right text-foreground">
                      ₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(0)}
                    </td>
                    <td className="p-2 text-right text-foreground">₹{Number(inv.tax).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        This is a reference summary generated from your own transaction data — it is not a
        submission to the GST portal. Actual GSTR filing requires your GSTIN login or a
        GST-registered filing service.
      </p>
    </div>
  );
}