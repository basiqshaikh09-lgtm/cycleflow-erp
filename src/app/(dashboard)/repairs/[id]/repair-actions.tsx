"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { addRepairPart, updateRepairStatus } from "@/services/repair.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface Product { id: string; name: string; sku: string; purchase_price: number; stock: number; }

const STATUS_OPTIONS = ["received", "diagnosed", "in_progress", "waiting_for_parts", "ready_for_delivery", "delivered", "cancelled"];

export default function RepairActions({
  repairId,
  organizationId,
  currentStatus,
  currentTaxPercent,
  products,
}: {
  repairId: string;
  organizationId: string;
  currentStatus: string;
  currentTaxPercent: number;
  products: Product[];
}) {
  const router = useRouter();
  const supabase = createClient();

  const [partProductId, setPartProductId] = useState("");
  const [partQuantity, setPartQuantity] = useState(1);
  const [partCost, setPartCost] = useState(0);
  const [partLoading, setPartLoading] = useState(false);

  const [newStatus, setNewStatus] = useState(currentStatus);
  const [statusNote, setStatusNote] = useState("");
  const [statusLoading, setStatusLoading] = useState(false);

  const [taxPercent, setTaxPercent] = useState(currentTaxPercent);
  const [taxLoading, setTaxLoading] = useState(false);

  function handleProductSelect(productId: string) {
    setPartProductId(productId);
    const product = products.find((p) => p.id === productId);
    setPartCost(product ? product.purchase_price : 0);
  }

  async function refreshTax(rate: number) {
    const { error } = await supabase.rpc("set_repair_tax", { p_repair_id: repairId, p_tax_percent: rate });
    if (error) console.error("Failed to refresh repair tax:", error);
  }

  async function handleAddPart() {
    if (!partProductId || partQuantity <= 0) { toast.error("Select a product and quantity."); return; }
    setPartLoading(true);
    try {
      await addRepairPart(supabase, { organizationId, repairId, productId: partProductId, quantity: partQuantity, cost: partCost });
      await refreshTax(taxPercent);
      setPartProductId(""); setPartQuantity(1); setPartCost(0);
      toast.success("Part added.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setPartLoading(false);
    }
  }

  async function handleTaxChange(rate: number) {
    setTaxPercent(rate);
    setTaxLoading(true);
    try {
      await refreshTax(rate);
      toast.success("Tax rate updated.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setTaxLoading(false);
    }
  }

  async function handleUpdateStatus() {
    setStatusLoading(true);
    try {
      await updateRepairStatus(supabase, { repairId, status: newStatus, note: statusNote || undefined });
      setStatusNote("");
      toast.success("Status updated.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setStatusLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-lg p-3 space-y-2">
          <h2 className="font-semibold text-xs text-foreground">Add Part</h2>
          <select value={partProductId} onChange={(e) => handleProductSelect(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-1.5 text-xs">
            <option value="">Select product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock: {p.stock}</option>)}
          </select>
          <div className="flex gap-1.5">
            <input type="number" min="1" value={partQuantity} onChange={(e) => setPartQuantity(Number(e.target.value))} className="w-16 border border-border bg-background rounded-md p-1.5 text-xs" />
            <input type="number" step="0.01" value={partCost} onChange={(e) => setPartCost(Number(e.target.value))} className="flex-1 border border-border bg-background rounded-md p-1.5 text-xs" />
          </div>
          <button onClick={handleAddPart} disabled={partLoading} className="w-full bg-brand text-brand-foreground rounded-md p-1.5 text-xs font-medium">
            {partLoading ? "Adding..." : "Add Part"}
          </button>
        </div>

        <div className="bg-card border border-border rounded-lg p-3 space-y-2">
          <h2 className="font-semibold text-xs text-foreground">Update Status</h2>
          <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-1.5 text-xs capitalize">
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
          <input value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Note (optional)" className="w-full border border-border bg-background rounded-md p-1.5 text-xs" />
          <button onClick={handleUpdateStatus} disabled={statusLoading} className="w-full bg-brand text-brand-foreground rounded-md p-1.5 text-xs font-medium">
            {statusLoading ? "Updating..." : "Update Status"}
          </button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-3">
        <h2 className="font-semibold text-xs text-foreground mb-2">GST on this Repair</h2>
        <div className="flex gap-1.5">
          {[0, 5, 18, 40].map((rate) => (
            <button
              key={rate}
              type="button"
              disabled={taxLoading}
              onClick={() => handleTaxChange(rate)}
              className={`flex-1 text-xs rounded-md py-1.5 border ${taxPercent === rate ? "bg-brand text-brand-foreground border-brand" : "border-border text-foreground"}`}
            >
              {rate}%
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}