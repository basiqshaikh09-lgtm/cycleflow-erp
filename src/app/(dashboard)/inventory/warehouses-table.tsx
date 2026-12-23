"use client";

import Link from "next/link";
import WarehouseRowActions from "./warehouse-row-actions";

interface Warehouse {
  id: string;
  name: string;
  address: string | null;
  is_default: boolean;
}

export default function WarehousesTable({
  warehouses,
  isAdmin,
}: {
  warehouses: Warehouse[];
  isAdmin: boolean;
}) {
  if (warehouses.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No warehouses yet — one will be created automatically the first time you add stock.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Address</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Default</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {warehouses.map((w) => (
              <tr key={w.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                  <Link prefetch={false} href={`/inventory/warehouses/${w.id}`} className="text-brand">{w.name}</Link>
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{w.address ?? "—"}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{w.is_default ? "Yes" : "No"}</td>
                <td className="px-3 py-1.5">
                  <WarehouseRowActions warehouseId={w.id} warehouseName={w.name} isDefault={w.is_default} canDelete={isAdmin} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sm:hidden divide-y divide-border">
        {warehouses.map((w) => (
          <div key={w.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <Link prefetch={false} href={`/inventory/warehouses/${w.id}`} className="font-medium text-sm text-brand">{w.name}</Link>
              {w.is_default && <span className="text-[10px] text-muted-foreground">Default</span>}
            </div>
            <p className="text-xs text-muted-foreground">{w.address ?? "No address set"}</p>
            <div className="flex items-center justify-end">
              <WarehouseRowActions warehouseId={w.id} warehouseName={w.name} isDefault={w.is_default} canDelete={isAdmin} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}