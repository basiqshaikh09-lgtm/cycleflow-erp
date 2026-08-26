"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

export default function QuickAddStock({
  organizationId,
  productId,
  productName,
  onAdded,
}: {
  organizationId: string;
  productId: string;
  productName: string;
  onAdded?: (newStock: number) => void;
}) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleAdd() {
    const quantity = Number(qty);
    if (!quantity || quantity <= 0) {
      toast.error("Enter a valid quantity.");
      return;
    }
    setLoading(true);
    try {
      const warehouse = await getOrCreateDefaultWarehouse(supabase, organizationId);
      const newBalance = await recordStockMovement(supabase, {
        organizationId,
        productId,
        warehouseId: warehouse.id,
        type: "restock",
        quantity,
        notes: "Quick stock add",
      });
      toast.success(`Added ${quantity} to ${productName}.`);
      onAdded?.(newBalance);
      setQty("");
      setOpen(false);
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-muted-foreground hover:text-foreground" title="Add stock">
        <Plus size={14} />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min="1"
        autoFocus
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        placeholder="Qty"
        className="w-14 border border-border bg-background text-foreground rounded p-1 text-[11px]"
      />
      <button type="button" onClick={handleAdd} disabled={loading} className="text-brand text-[11px] font-medium">
        {loading ? "..." : "Add"}
      </button>
      <button type="button" onClick={() => { setOpen(false); setQty(""); }} className="text-muted-foreground">
        <X size={12} />
      </button>
    </div>
  );
}