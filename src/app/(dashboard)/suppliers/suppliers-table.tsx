"use client";

import Link from "next/link";
import SupplierRowActions from "./supplier-row-actions";

interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  outstanding_amount: number;
}

export default function SuppliersTable({
  suppliers,
  isAdmin,
}: {
  suppliers: Supplier[];
  isAdmin: boolean;
}) {
  if (suppliers.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No suppliers yet. Click "Add Supplier" to create your first one.</p>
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
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Contact Person</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Phone</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Outstanding</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{s.name}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{s.contact_person ?? "—"}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{s.phone ?? "—"}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">
                  {s.outstanding_amount > 0 ? (
                    <span className="text-red-600 font-medium">₹{s.outstanding_amount}</span>
                  ) : (
                    <span className="text-foreground">₹0</span>
                  )}
                </td>
                <td className="px-3 py-1.5">
                  <SupplierRowActions supplierId={s.id} supplierName={s.name} canDelete={isAdmin} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sm:hidden divide-y divide-border">
        {suppliers.map((s) => (
          <div key={s.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm text-foreground">{s.name}</span>
              {s.outstanding_amount > 0 ? (
                <span className="text-red-600 font-medium text-xs">₹{s.outstanding_amount} due</span>
              ) : (
                <span className="text-xs text-muted-foreground">₹0 due</span>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{s.contact_person ?? "No contact set"}</span>
              <span>{s.phone ?? "—"}</span>
            </div>
            <div className="flex items-center justify-end">
              <SupplierRowActions supplierId={s.id} supplierName={s.name} canDelete={isAdmin} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}