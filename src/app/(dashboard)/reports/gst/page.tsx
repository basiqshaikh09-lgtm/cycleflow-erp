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

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">GST Summary Reports</h1>
        <p className="text-slate-500 text-sm">
          Reference summary for {months[month - 1]} {year} — use alongside your CA for actual GSTR filing.
        </p>
      </div>

      <form className="flex gap-3">
        <select name="month" defaultValue={month} className="border rounded-lg p-2 text-sm">
          {months.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <select name="year" defaultValue={year} className="border rounded-lg p-2 text-sm">
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <button type="submit" className="border rounded-lg px-4 py-2 text-sm font-medium">
          View
        </button>
      </form>

      <div className="bg-white rounded-2xl border p-6">
        <h2 className="font-semibold mb-3">GSTR-1 — Outward Supplies (Sales)</h2>

        <p className="text-sm font-medium mb-2">B2B Invoices (customer has GSTIN)</p>
        {b2b.length === 0 ? (
          <p className="text-slate-500 text-sm mb-4">No B2B invoices this period.</p>
        ) : (
          <div className="overflow-x-auto mb-4">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-2">Invoice #</th>
                  <th className="p-2">Customer</th>
                  <th className="p-2">GSTIN</th>
                  <th className="p-2 text-right">Taxable Value</th>
                  <th className="p-2 text-right">Tax</th>
                </tr>
              </thead>
              <tbody>
                {b2b.map((inv: any) => (
                  <tr key={inv.id} className="border-t">
                    <td className="p-2">{inv.invoice_number}</td>
                    <td className="p-2">{inv.customers?.name}</td>
                    <td className="p-2">{inv.customers?.gst}</td>
                    <td className="p-2 text-right">
                      ₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(2)}
                    </td>
                    <td className="p-2 text-right">₹{Number(inv.tax).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-sm font-medium mb-2">B2C Aggregate (no GSTIN)</p>
        <div className="text-sm flex justify-between border-t pt-2">
          <span className="text-slate-500">Taxable Value</span>
          <span>₹{b2cTaxable.toFixed(2)}</span>
        </div>
        <div className="text-sm flex justify-between">
          <span className="text-slate-500">Total Tax</span>
          <span>₹{b2cTax.toFixed(2)}</span>
        </div>
      </div>

      <div className="bg-white rounded-2xl border p-6">
        <h2 className="font-semibold mb-3">HSN-wise Summary</h2>
        {Object.keys(hsnSummary).length === 0 ? (
          <p className="text-slate-500 text-sm">No sales this period.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2">HSN Code</th>
                <th className="p-2">Quantity</th>
                <th className="p-2 text-right">Taxable Value</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(hsnSummary).map((h) => (
                <tr key={h.hsn} className="border-t">
                  <td className="p-2">{h.hsn}</td>
                  <td className="p-2">{h.qty}</td>
                  <td className="p-2 text-right">₹{h.taxable.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-white rounded-2xl border p-6">
        <h2 className="font-semibold mb-3">GSTR-2 — Inward Supplies (Purchases)</h2>
        {purchases.length === 0 ? (
          <p className="text-slate-500 text-sm">No purchases this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-2">Invoice #</th>
                  <th className="p-2">Supplier</th>
                  <th className="p-2">GSTIN</th>
                  <th className="p-2 text-right">Taxable Value</th>
                  <th className="p-2 text-right">Tax</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((inv: any) => (
                  <tr key={inv.id} className="border-t">
                    <td className="p-2">{inv.invoice_number}</td>
                    <td className="p-2">{inv.suppliers?.name}</td>
                    <td className="p-2">{inv.suppliers?.gst ?? "—"}</td>
                    <td className="p-2 text-right">
                      ₹{(Number(inv.subtotal) - Number(inv.discount)).toFixed(2)}
                    </td>
                    <td className="p-2 text-right">₹{Number(inv.tax).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        This is a reference summary generated from your own transaction data — it is not a
        submission to the GST portal. Actual GSTR filing requires your GSTIN login or a
        GST-registered filing service.
      </p>
    </div>
  );
}