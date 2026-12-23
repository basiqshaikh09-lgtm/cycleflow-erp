"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { addRepairPart, setRepairDiscount, updateRepairStatus } from "@/services/repair.service";
import { startingPartPrice } from "@/lib/repair-totals";
import { formatMoney } from "@/lib/money";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface Product { id: string; name: string; sku: string; selling_price: number; stock: number; }

const STATUS_OPTIONS = ["received", "diagnosed", "in_progress", "waiting_for_parts", "ready_for_delivery", "delivered", "cancelled"];

export default function RepairActions({
  repairId,
  organizationId,
  currentStatus,
  currentTaxPercent,
  products,
  inclusive,
  currentDiscount,
  gross,
  canDiscount,
}: {
  repairId: string;
  organizationId: string;
  currentStatus: string;
  currentTaxPercent: number;
  products: Product[];
  inclusive: boolean;
  currentDiscount: number;
  gross: number;
  canDiscount: boolean;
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

  const [discount, setDiscount] = useState(currentDiscount > 0 ? String(currentDiscount) : "");
  const [discountLoading, setDiscountLoading] = useState(false);

  async function handleDiscount(value: number) {
    if (discountLoading) return;
    if (!Number.isFinite(value) || value < 0 || value > gross) { toast.error("The discount can't be negative or more than the repair amount."); return; }
    setDiscountLoading(true);
    try {
      await setRepairDiscount(supabase, repairId, value);
      setDiscount(value > 0 ? String(Math.round(value)) : "");
      toast.success(value > 0 ? "Discount applied." : "Discount removed.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setDiscountLoading(false);
    }
  }

  function handleProductSelect(productId: string) {
    setPartProductId(productId);
    const product = products.find((p) => p.id === productId);
    setPartCost(product ? startingPartPrice(product.selling_price, inclusive, taxPercent) : 0);
  }

  async function refreshTax(rate: number) {
    const { error } = await supabase.rpc("set_repair_tax", { p_repair_id: repairId, p_tax_percent: rate });
    if (error) throw error;
  }

  async function handleAddPart() {
    if (!partProductId || partQuantity <= 0) { toast.error("Select a product and quantity."); return; }
    setPartLoading(true);
    try {
      await addRepairPart(supabase, { organizationId, repairId, productId: partProductId, quantity: partQuantity, cost: partCost });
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
            <input type="number" step="0.01" value={partCost} onChange={(e) => setPartCost(Number(e.target.value))} className="flex-1 min-w-0 border border-border bg-background text-foreground rounded-md p-1.5 text-xs" aria-label="Price each" />
          </div>
          <p className="text-[11px] text-muted-foreground">Quantity, then price each {inclusive ? "including GST" : "before GST"}. Starts with your selling price.</p>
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

      {canDiscount && (
        <form onSubmit={(e) => { e.preventDefault(); handleDiscount(Number(discount || 0)); }} className="bg-card border border-border rounded-lg p-3 space-y-2">
          <h2 className="font-semibold text-xs text-foreground">Discount on this bill (₹)</h2>
          <div className="flex gap-1.5">
            <input type="number" inputMode="numeric" min="0" step="1" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" className="flex-1 min-w-0 border border-border bg-background text-foreground rounded-md p-1.5 text-xs" aria-label="Discount" />
            <button type="submit" disabled={discountLoading} className="bg-brand text-brand-foreground rounded-md px-3 text-xs font-medium disabled:opacity-60">{discountLoading ? "..." : "Apply"}</button>
            {currentDiscount > 0 && <button type="button" disabled={discountLoading} onClick={() => handleDiscount(0)} className="border border-border rounded-md px-3 text-xs text-foreground">Remove</button>}
          </div>
          <p className="text-[11px] text-muted-foreground">Labour and parts now come to {formatMoney(gross)}. Add all parts first, then the discount. GST is worked out after it.</p>
        </form>
      )}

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