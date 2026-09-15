import { getCurrentOrg } from "@/lib/get-current-org";

const MOVEMENT_TYPES = ["sale", "purchase", "repair", "opening", "restock", "transfer_in", "transfer_out", "damaged", "lost", "found", "correction"];

export default async function StockLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string }>;
}) {
  const { supabase, org } = await getCurrentOrg();
  const params = await searchParams;

  let query = supabase
    .from("stock_ledger")
    .select("*, products(name, sku), warehouses(name)")
    .eq("organization_id", org.id);

  if (params.from) query = query.gte("created_at", params.from);
  if (params.to) query = query.lte("created_at", params.to + "T23:59:59");
  if (params.type) query = query.eq("type", params.type);

  const { data: entries } = await query.order("created_at", { ascending: false }).limit(200);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Stock History</h1>
        <p className="text-muted-foreground text-xs">Every stock movement across all products and warehouses</p>
      </div>

      <form action="/inventory/stock-ledger" method="get" className="flex flex-wrap gap-2">
        <input type="date" name="from" defaultValue={params.from} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs" />
        <input type="date" name="to" defaultValue={params.to} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs" />
        <select name="type" defaultValue={params.type ?? ""} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs">
          <option value="">All Types</option>
          {MOVEMENT_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
        </select>
        <button type="submit" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Filter</button>
        {(params.from || params.to || params.type) && (
          <a href="/inventory/stock-ledger" className="text-xs text-muted-foreground underline self-center">Clear</a>
        )}
      </form>

      <div className="rounded-lg border border-border bg-card">
        {!entries || entries.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No stock movements found for this filter.</p>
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