"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { updatePOStatus, receivePurchaseOrder } from "@/services/purchase-order.service";

export default function POActions({
  poId,
  status,
  total,
}: {
  poId: string;
  status: string;
  total: number;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState(total);

  async function handleSend() {
    setLoading(true);
    try {
      await updatePOStatus(supabase, poId, "sent");
      toast.success("Marked as sent to supplier.");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to update.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReceive() {
    setLoading(true);
    try {
      await receivePurchaseOrder(supabase, poId, paymentMethod, amountPaid);
      toast.success("Stock received and billed.");
      router.push("/purchases");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to receive order.");
    } finally {
      setLoading(false);
    }
  }

  if (status === "received") {
    return <div className="bg-green-50 text-green-700 rounded-lg p-3 text-xs">This purchase order has been received and billed.</div>;
  }

  if (status === "draft") {
    return (
      <button onClick={handleSend} disabled={loading} className="w-full border border-border rounded-md p-2 text-xs font-medium text-foreground">
        {loading ? "Updating..." : "Mark as Sent to Supplier"}
      </button>
    );
  }

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <h2 className="font-semibold text-xs text-foreground">Receive Stock &amp; Create Bill</h2>
      <div className="grid grid-cols-2 gap-2">
        <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="card">Card</option>
          <option value="credit">Credit</option>
        </select>
        <input type="number" step="0.01" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
      </div>
      <button onClick={handleReceive} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
        {loading ? "Processing..." : "Receive & Create Purchase Bill"}
      </button>
    </div>
  );
}