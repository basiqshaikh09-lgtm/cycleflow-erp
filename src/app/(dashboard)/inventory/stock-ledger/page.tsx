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
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Stock History</h1>
        <p className="text-slate-500">
          Every stock movement across all products and warehouses.
        </p>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!entries || entries.length === 0 ? (
          <p className="text-slate-600 p-8">No stock movements yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Date</th>
                <th className="p-4">Product</th>
                <th className="p-4">Warehouse</th>
                <th className="p-4">Type</th>
                <th className="p-4">Change</th>
                <th className="p-4">Balance After</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e: any) => (
                <tr key={e.id} className="border-t">
                  <td className="p-4">
                    {new Date(e.created_at).toLocaleString()}
                  </td>
                  <td className="p-4">
                    {e.products?.name}{" "}
                    <span className="text-slate-400">({e.products?.sku})</span>
                  </td>
                  <td className="p-4">{e.warehouses?.name}</td>
                  <td className="p-4 capitalize">{e.type}</td>
                  <td
                    className={
                      e.quantity >= 0
                        ? "p-4 text-green-600 font-medium"
                        : "p-4 text-red-600 font-medium"
                    }
                  >
                    {e.quantity >= 0 ? `+${e.quantity}` : e.quantity}
                  </td>
                  <td className="p-4">{e.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}