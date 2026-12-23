"use client";

import Link from "next/link";

interface Invoice {
  id: string;
  invoice_number: string;
  total: number;
  amount_paid: number;
  amount_due: number;
  created_at: string;
  suppliers: { name: string } | null;
}

export default function PurchasesTable({ invoices }: { invoices: Invoice[] }) {
  if (invoices.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No purchases yet. Click "New Purchase" to record your first one.</p>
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
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Supplier</th>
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
                <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                  <Link prefetch={false} href={`/purchases/${inv.id}`} className="text-brand">{inv.invoice_number}</Link>
                </td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{inv.suppliers?.name ?? "—"}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-foreground">₹{inv.total}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">₹{inv.amount_paid}</td>
                <td className="px-3 py-1.5 whitespace-nowrap">
                  {inv.amount_due > 0 ? <span className="text-red-600 font-medium">₹{inv.amount_due}</span> : <span className="text-foreground">₹0</span>}
                </td>
                <td className="px-3 py-1.5">
                  {inv.amount_due > 0 && (
                    <Link prefetch={false} href={`/purchases/${inv.id}/payment`} className="text-brand text-xs font-medium">Pay</Link>
                  )}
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
              <Link prefetch={false} href={`/purchases/${inv.id}`} className="font-medium text-sm text-brand">{inv.invoice_number}</Link>
              <span className="text-xs text-muted-foreground">{new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{inv.suppliers?.name ?? "—"}</span>
              <span className="text-foreground font-medium">₹{inv.total}</span>
            </div>
            <div className="flex items-center justify-between">
              {inv.amount_due > 0 ? (
                <span className="text-red-600 font-medium text-xs">₹{inv.amount_due} due</span>
              ) : (
                <span className="text-xs text-muted-foreground">Fully paid</span>
              )}
              {inv.amount_due > 0 && (
                <Link prefetch={false} href={`/purchases/${inv.id}/payment`} className="text-brand text-xs font-medium">Pay</Link>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}