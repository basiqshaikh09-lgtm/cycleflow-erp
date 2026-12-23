import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import WarehousesTable from "./warehouses-table";

export default async function InventoryPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Inventory")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Inventory.</p></div>;
  }

  const { data: warehouses } = await supabase
    .from("warehouses")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at");

  const isAdmin = role === "owner" || role === "admin";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Inventory</h1>
        <p className="text-muted-foreground text-xs">Manage warehouses and stock movement</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link prefetch={false} href="/inventory/stock-ledger" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">View Stock History</Link>
        <Link prefetch={false} href="/inventory/adjust" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Adjust Stock</Link>
        <Link prefetch={false} href="/inventory/transfer" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Transfer Stock</Link>
        <Link prefetch={false} href="/inventory/warehouses/add" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">+ Add Warehouse</Link>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-2 text-foreground">Warehouses</h2>
        <p className="text-xs text-muted-foreground mb-2">Tap a warehouse name to see what's stocked there.</p>
        <WarehousesTable warehouses={warehouses ?? []} isAdmin={isAdmin} />
      </div>
    </div>
  );
}