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
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Inventory</h1>
        <p className="text-muted-foreground text-xs">Manage warehouses and stock movement</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/inventory/stock-ledger" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">View Stock History</Link>
        <Link href="/inventory/adjust" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Adjust Stock</Link>
        <Link href="/inventory/transfer" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Transfer Stock</Link>
        <Link href="/inventory/warehouses/add" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">+ Add Warehouse</Link>
      </div>

      <div>
        <h2 className="text-sm font-semibold mb-2 text-foreground">Warehouses</h2>
        <div className="rounded-lg border border-border bg-card">
          {!warehouses || warehouses.length === 0 ? (
            <p className="text-muted-foreground p-6 text-xs">No warehouses yet — one will be created automatically the first time you add stock.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Address</th>
                    <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Default</th>
                  </tr>
                </thead>
                <tbody>
                  {warehouses.map((w) => (
                    <tr key={w.id} className="border-t border-border hover:bg-muted/50">
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{w.name}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{w.address ?? "—"}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{w.is_default ? "Yes" : "No"}</td>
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