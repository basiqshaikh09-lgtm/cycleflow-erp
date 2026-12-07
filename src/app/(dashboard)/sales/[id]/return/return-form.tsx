"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createCreditNote } from "@/services/credit-note.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";
import { maxReturnable, refundFor, type ReturnLine } from "@/lib/returns";

export default function ReturnForm({
  organizationId,
  invoiceId,
  amountDue,
  lines,
}: {
  organizationId: string;
  invoiceId: string;
  amountDue: number;
  lines: ReturnLine[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const selected = lines.filter((l) => (quantities[l.product_id] ?? 0) > 0);
  const totalRefund = selected.reduce((sum, l) => sum + refundFor(l, quantities[l.product_id] ?? 0), 0);
  const reducesDue = Math.min(totalRefund, Math.max(amountDue, 0));
  const cashBack = totalRefund - reducesDue;

  function setQty(line: ReturnLine, value: number) {
    const clean = Math.min(Math.max(Math.round(value) || 0, 0), maxReturnable(line));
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
      await createCreditNote(supabase, {
        organizationId,
        salesInvoiceId: invoiceId,
        reason: reason.trim() || undefined,
        items: selected.map((l) => ({ product_id: l.product_id, quantity: quantities[l.product_id] })),
        idempotencyKey,
      });
      toast.success("Return recorded. Stock has been added back.");
      router.push("/sales/returns");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="space-y-2">
        {lines.map((line) => {
          const max = maxReturnable(line);
          const qty = quantities[line.product_id] ?? 0;
          return (
            <div key={line.product_id} className="border border-border rounded-md p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{line.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {line.sku} • Sold {line.sold}{line.returned > 0 ? ` • Already returned ${line.returned}` : ""}
                  </p>
                </div>
                <p className="text-xs font-medium text-foreground whitespace-nowrap">
                  {qty > 0 ? formatMoney(refundFor(line, qty)) : "—"}
                </p>
              </div>

              {max === 0 ? (
                <p className="text-[10px] text-muted-foreground">Everything on this line has already been returned.</p>
              ) : (
                <label className="text-[10px] text-muted-foreground block">
                  Quantity to return (up to {max})
                  <input
                    type="number"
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
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong size, defective" className={input} />
      </label>

      <div className="border-t border-border pt-3 space-y-1 text-xs">
        <div className="flex justify-between font-semibold text-sm">
          <span className="text-foreground">Total refund</span>
          <span className="text-foreground">{formatMoney(totalRefund)}</span>
        </div>
        {totalRefund > 0 && (
          <>
            {reducesDue > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Reduces what the customer still owes</span>
                <span className="text-foreground">{formatMoney(reducesDue)}</span>
              </div>
            )}
            {cashBack > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Money to give back</span>
                <span className="text-foreground">{formatMoney(cashBack)}</span>
              </div>
            )}
          </>
        )}
      </div>

      <button type="submit" disabled={loading || selected.length === 0} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-xs font-medium disabled:opacity-50">
        {loading ? "Saving..." : "Record Return"}
      </button>
    </form>
  );
}