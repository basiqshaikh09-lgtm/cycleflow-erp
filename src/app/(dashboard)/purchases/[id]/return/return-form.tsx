"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createDebitNote } from "@/services/debit-note.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";
import { maxPurchaseReturnable, purchaseReturnValue, type PurchaseReturnLine } from "@/lib/purchase-returns";

export default function PurchaseReturnForm({
  organizationId,
  purchaseInvoiceId,
  amountDue,
  lines,
}: {
  organizationId: string;
  purchaseInvoiceId: string;
  amountDue: number;
  lines: PurchaseReturnLine[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const selected = lines.filter((l) => (quantities[l.product_id] ?? 0) > 0);
  const values = selected.map((l) => purchaseReturnValue(l, quantities[l.product_id] ?? 0));
  const total = values.reduce((s, v) => s + v.total, 0);
  const tax = values.reduce((s, v) => s + v.tax, 0);
  const offDue = Math.min(total, Math.max(amountDue, 0));
  const cashBack = total - offDue;

  function setQty(line: PurchaseReturnLine, value: number) {
    const clean = Math.min(Math.max(Math.round(value) || 0, 0), maxPurchaseReturnable(line));
    setQuantities((prev) => ({ ...prev, [line.product_id]: clean }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (selected.length === 0) {
      toast.error("Choose at least one item to return.");
      return;
    }
    setLoading(true);
    try {
      await createDebitNote(supabase, {
        organizationId,
        purchaseInvoiceId,
        reason: reason.trim() || undefined,
        items: selected.map((l) => ({ product_id: l.product_id, quantity: quantities[l.product_id] })),
        idempotencyKey,
      });
      toast.success("Return recorded. Stock and the supplier balance have been updated.");
      router.push(`/purchases/${purchaseInvoiceId}`);
      router.refresh();
    } catch (err: any) {
      const msg = String(err?.message ?? "");
      if (msg.includes("insufficient_stock")) {
        toast.error("Not enough of this item is in stock (main warehouse) to return. It may already be sold.");
      } else {
        toast.error(getFriendlyErrorMessage(err));
      }
      setLoading(false);
    }
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="space-y-2">
        {lines.map((line) => {
          const max = maxPurchaseReturnable(line);
          const qty = quantities[line.product_id] ?? 0;
          return (
            <div key={line.product_id} className="border border-border rounded-md p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{line.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {line.sku} • Bought {line.bought}{line.returned > 0 ? ` • Already returned ${line.returned}` : ""}
                  </p>
                </div>
                <p className="text-xs font-medium text-foreground whitespace-nowrap">
                  {qty > 0 ? formatMoney(purchaseReturnValue(line, qty).total) : "—"}
                </p>
              </div>

              {max === 0 ? (
                <p className="text-[10px] text-muted-foreground">Everything on this line has already been returned.</p>
              ) : (
                <label className="text-[10px] text-muted-foreground block">
                  Quantity to return (up to {max})
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max={max}
                    value={qty}
                    onChange={(e) => setQty(line, Number(e.target.value))}
                    className={input}
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>

      <label className="text-[10px] text-muted-foreground block">
        Reason (optional)
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged, wrong model" className={input} />
      </label>

      <div className="border-t border-border pt-3 space-y-1 text-xs">
        <div className="flex justify-between font-semibold text-sm">
          <span className="text-foreground">Return value</span>
          <span className="text-foreground">{formatMoney(total)}</span>
        </div>
        {total > 0 && (
          <>
            <div className="flex justify-between">
              <span className="text-muted-foreground">GST input credit given back</span>
              <span className="text-foreground">{formatMoney(tax)}</span>
            </div>
            {offDue > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Comes off what you owe this supplier</span>
                <span className="text-foreground">{formatMoney(offDue)}</span>
              </div>
            )}
            {cashBack > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Money the supplier gives back to you (recorded as cash)</span>
                <span className="text-foreground">{formatMoney(cashBack)}</span>
              </div>
            )}
          </>
        )}
      </div>

      <p className="text-[10px] text-muted-foreground">
        Stock goes down from the main warehouse. A debit note (DN-…) is created and appears in the GST report and the Tally export.
      </p>

      <button type="submit" disabled={loading || selected.length === 0} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-xs font-medium disabled:opacity-50">
        {loading ? "Saving..." : "Record Return"}
      </button>
    </form>
  );
}
