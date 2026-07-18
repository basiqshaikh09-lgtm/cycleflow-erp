import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function InventoryPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: warehouses } = await supabase
    .from("warehouses")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Inventory</h1>
        <p className="text-slate-500">Manage warehouses and stock movement.</p>
      </div>

      <div className="flex gap-3">
        <Link
          href="/inventory/stock-ledger"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          View Stock History
        </Link>
        <Link
          href="/inventory/adjust"
          className="border rounded-lg px-4 py-2 text-sm font-medium"
        >
          Adjust Stock
        </Link>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Warehouses</h2>
        <div className="rounded-2xl border bg-white overflow-hidden">
          {!warehouses || warehouses.length === 0 ? (
            <p className="text-slate-600 p-8">
              No warehouses yet — one will be created automatically the first
              time you add stock.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4">Name</th>
                  <th className="p-4">Address</th>
                  <th className="p-4">Default</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w) => (
                  <tr key={w.id} className="border-t">
                    <td className="p-4 font-medium">{w.name}</td>
                    <td className="p-4">{w.address ?? "—"}</td>
                    <td className="p-4">{w.is_default ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}