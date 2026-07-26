import { getCurrentOrg } from "@/lib/get-current-org";

export default async function StockLedgerPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: entries } = await supabase
    .from("stock_ledger")
    .select("*, products(name, sku), warehouses(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Stock History</h1>
        <p className="text-muted-foreground text-xs">Every stock movement across all products and warehouses</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!entries || entries.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No stock movements yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">Date</th>
                  <th className="px-3 py-2 text-foreground font-medium">Product</th>
                  <th className="px-3 py-2 text-foreground font-medium">Warehouse</th>
                  <th className="px-3 py-2 text-foreground font-medium">Type</th>
                  <th className="px-3 py-2 text-foreground font-medium">Change</th>
                  <th className="px-3 py-2 text-foreground font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e: any) => (
                  <tr key={e.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 text-muted-foreground">{new Date(e.created_at).toLocaleString()}</td>
                    <td className="px-3 py-1.5 text-foreground">{e.products?.name} <span className="text-muted-foreground">({e.products?.sku})</span></td>
                    <td className="px-3 py-1.5 text-muted-foreground">{e.warehouses?.name}</td>
                    <td className="px-3 py-1.5 capitalize text-muted-foreground">{e.type}</td>
                    <td className={e.quantity >= 0 ? "px-3 py-1.5 text-green-600 font-medium" : "px-3 py-1.5 text-red-600 font-medium"}>
                      {e.quantity >= 0 ? `+${e.quantity}` : e.quantity}
                    </td>
                    <td className="px-3 py-1.5 text-foreground">{e.balance_after}</td>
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