"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createCreditNote } from "@/services/credit-note.service";

interface InvoiceItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  products: { name: string; sku: string };
}

export default function ReturnForm({
  organizationId,
  invoiceId,
  customerId,
  items,
}: {
  organizationId: string;
  invoiceId: string;
  customerId: string | null;
  items: InvoiceItem[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  function toggleItem(item: InvoiceItem) {
    setSelected((prev) => {
      const next = { ...prev };
      if (item.product_id in next) {
        delete next[item.product_id];
      } else {
        next[item.product_id] = item.quantity;
      }
      return next;
    });
  }

  function updateQty(productId: string, qty: number, max: number) {
    setSelected((prev) => ({ ...prev, [productId]: Math.min(Math.max(1, qty), max) }));
  }

  async function handleSubmit() {
    const returnItems = items
      .filter((i) => i.product_id in selected)
      .map((i) => ({
        product_id: i.product_id,
        quantity: selected[i.product_id],
        unit_price: Number(i.unit_price),
      }));

    if (returnItems.length === 0) {
      toast.error("Select at least one item to return.");
      return;
    }

    setLoading(true);
    try {
      await createCreditNote(supabase, {
        organizationId,
        salesInvoiceId: invoiceId,
        customerId: customerId ?? undefined,
        reason,
        items: returnItems,
      });

      toast.success("Return processed.");
      router.push("/sales/returns");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to process return.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border p-6 space-y-4">
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 border-b pb-3">
            <input
              type="checkbox"
              checked={item.product_id in selected}
              onChange={() => toggleItem(item)}
            />
            <div className="flex-1">
              <p className="font-medium">{item.products?.name}</p>
              <p className="text-xs text-slate-400">
                {item.products?.sku} — sold qty: {item.quantity}
              </p>
            </div>
            {item.product_id in selected && (
              <input
                type="number"
                min="1"
                max={item.quantity}
                value={selected[item.product_id]}
                onChange={(e) => updateQty(item.product_id, Number(e.target.value), item.quantity)}
                className="w-20 border rounded-lg p-2 text-sm"
              />
            )}
          </div>
        ))}
      </div>

      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason for return (optional)"
        className="w-full border rounded-lg p-3"
      />

      <button
        onClick={handleSubmit}
        disabled={loading}
        className="w-full bg-black text-white rounded-lg p-3 font-medium"
      >
        {loading ? "Processing..." : "Process Return"}
      </button>
    </div>
  );
}