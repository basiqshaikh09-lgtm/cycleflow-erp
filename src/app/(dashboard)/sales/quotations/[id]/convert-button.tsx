"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { convertQuotationToInvoice } from "@/services/sales.service";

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

  async function handleConvert() {
    setLoading(true);
    try {
      const invoice = await convertQuotationToInvoice(
        supabase,
        quotationId,
        paymentMethod,
        amountPaid
      );
      toast.success("Converted to invoice.");
      router.push(`/receipt/${invoice.id}`);
    } catch (err: any) {
      toast.error(err.message ?? "Failed to convert.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border p-6 space-y-4">
      <h2 className="font-semibold">Convert to Invoice</h2>
      <div className="grid grid-cols-2 gap-4">
        <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="border rounded-lg p-3">
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="card">Card</option>
          <option value="credit">Credit</option>
        </select>
        <input
          type="number"
          step="0.01"
          value={amountPaid}
          onChange={(e) => setAmountPaid(Number(e.target.value))}
          className="border rounded-lg p-3"
        />
      </div>
      <button
        onClick={handleConvert}
        disabled={loading}
        className="w-full bg-black text-white rounded-lg p-3 font-medium"
      >
        {loading ? "Converting..." : "Convert to Invoice"}
      </button>
    </div>
  );
}