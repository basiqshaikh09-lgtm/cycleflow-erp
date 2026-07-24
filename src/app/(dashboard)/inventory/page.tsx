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
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Inventory</h1>
        <p className="text-muted-foreground text-sm md:text-base">Manage warehouses and stock movement.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/inventory/stock-ledger" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium">View Stock History</Link>
        <Link href="/inventory/adjust" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-foreground">Adjust Stock</Link>
        <Link href="/inventory/transfer" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-foreground">Transfer Stock</Link>
        <Link href="/inventory/warehouses/add" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-foreground">+ Add Warehouse</Link>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3 text-foreground">Warehouses</h2>
        <div className="rounded-2xl border border-border bg-card">
          {!warehouses || warehouses.length === 0 ? (
            <p className="text-muted-foreground p-8">No warehouses yet — one will be created automatically the first time you add stock.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="p-4 whitespace-nowrap text-foreground">Name</th>
                    <th className="p-4 whitespace-nowrap text-foreground">Address</th>
                    <th className="p-4 whitespace-nowrap text-foreground">Default</th>
                  </tr>
                </thead>
                <tbody>
                  {warehouses.map((w) => (
                    <tr key={w.id} className="border-t border-border">
                      <td className="p-4 font-medium whitespace-nowrap text-foreground">{w.name}</td>
                      <td className="p-4 whitespace-nowrap text-foreground">{w.address ?? "—"}</td>
                      <td className="p-4 whitespace-nowrap text-foreground">{w.is_default ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}