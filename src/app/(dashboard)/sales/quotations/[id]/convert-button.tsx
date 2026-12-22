"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { convertQuotationToInvoice } from "@/services/sales.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";

export default function ConvertButton({
  quotationId,
  total,
}: {
  quotationId: string;
  total: number;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState(total);
  const [loading, setLoading] = useState(false);

  function changeMethod(method: string) {
    setPaymentMethod(method);
    if (method === "credit") setAmountPaid(0);
    else if (amountPaid === 0) setAmountPaid(total);
  }

  async function handleConvert() {
    if (loading) return;
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      toast.error("Enter a valid amount received.");
      return;
    }
    if (amountPaid > total) {
      toast.error("The amount received is more than the quotation total.");
      return;
    }
    setLoading(true);
    try {
      const invoice = await convertQuotationToInvoice(supabase, quotationId, paymentMethod, amountPaid);
      toast.success("Converted to a bill. Stock has been updated.");
      window.location.assign(`/receipt/${invoice.id}`); // full page load to the printable bill
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";
  const due = Math.max(total - (Number(amountPaid) || 0), 0);

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Convert to bill</h2>
        <p className="text-[11px] text-muted-foreground">Makes a tax invoice at the quoted prices and takes the items out of stock.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[10px] text-muted-foreground">Payment
          <select value={paymentMethod} onChange={(e) => changeMethod(e.target.value)} className={input}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="credit">Credit (pay later)</option>
          </select>
        </label>
        <label className="text-[10px] text-muted-foreground">Amount received (₹)
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max={total}
            step="1"
            value={amountPaid}
            onChange={(e) => setAmountPaid(Number(e.target.value))}
            className={input}
          />
        </label>
      </div>
      {due > 0 && <p className="text-[11px] text-muted-foreground">Will be added to the customer&apos;s dues: {formatMoney(due)}</p>}
      <button
        type="button"
        onClick={handleConvert}
        disabled={loading}
        className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-xs font-medium disabled:opacity-50"
      >
        {loading ? "Converting..." : `Convert to bill (${formatMoney(total)})`}
      </button>
    </div>
  );
}
