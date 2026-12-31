"use client";

import Link from "next/link";
import ReturnedTag from "@/components/returned-tag";
import type { ReturnState } from "@/lib/returns";

interface Invoice {
  id: string;
  invoice_number: string;
  total: number;
  amount_paid: number;
  amount_due: number;
  created_at: string;
  customers: { name: string } | null;
  returned: ReturnState;
}

export default function SalesTable({ invoices, canEdit = false }: { invoices: Invoice[]; canEdit?: boolean }) {
  if (invoices.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No sales yet. Click "New Sale" to create your first invoice.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Invoice #</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Customer</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Date</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Total</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Paid</th>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Due</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{inv.invoice_number} <ReturnedTag state={inv.returned} /></td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{inv.customers?.name ?? "Walk-in"}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-foreground">₹{inv.total}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">₹{inv.amount_paid}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">
                  {inv.amount_due > 0 ? <span className="text-red-600 font-medium">₹{inv.amount_due}</span> : <span className="text-foreground">₹0</span>}
                </td>
                <td className="px-3 py-1.5 flex gap-2 whitespace-nowrap">
                  <a href={`/receipt/${inv.id}`} className="text-brand text-xs font-medium">View</a>
                  {inv.amount_due > 0 && (
                    <Link prefetch={false} href={`/sales/${inv.id}/payment`} className="text-brand text-xs font-medium">Pay</Link>
                  )}
                  {canEdit && inv.returned === "none" && <Link prefetch={false} href={`/sales/${inv.id}/edit`} className="text-brand text-xs font-medium">Edit</Link>}
                  {inv.returned !== "all" && <Link prefetch={false} href={`/sales/${inv.id}/return`} className="text-brand text-xs font-medium">Return</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sm:hidden divide-y divide-border">
        {invoices.map((inv) => (
          <div key={inv.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm text-foreground">{inv.invoice_number} <ReturnedTag state={inv.returned} /></span>
              <span className="text-xs text-muted-foreground">{new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{inv.customers?.name ?? "Walk-in"}</span>
              <span className="text-foreground font-medium">₹{inv.total}</span>
            </div>
            <div className="flex items-center justify-between">
              {inv.amount_due > 0 ? (
                <span className="text-red-600 font-medium text-xs">₹{inv.amount_due} due</span>
              ) : (
                <span className="text-xs text-muted-foreground">Fully paid</span>
              )}
              <div className="flex gap-3">
                <a href={`/receipt/${inv.id}`} className="text-brand text-xs font-medium">View</a>
                {inv.amount_due > 0 && (
                  <Link prefetch={false} href={`/sales/${inv.id}/payment`} className="text-brand text-xs font-medium">Pay</Link>
                )}
                {canEdit && inv.returned === "none" && <Link prefetch={false} href={`/sales/${inv.id}/edit`} className="text-brand text-xs font-medium">Edit</Link>}
                {inv.returned !== "all" && <Link prefetch={false} href={`/sales/${inv.id}/return`} className="text-brand text-xs font-medium">Return</Link>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}