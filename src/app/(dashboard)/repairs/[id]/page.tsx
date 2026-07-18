"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { addRepairPart, updateRepairStatus } from "@/services/repair.service";

interface Product {
  id: string;
  name: string;
  sku: string;
  purchase_price: number;
  stock: number;
}

const STATUS_OPTIONS = [
  "received",
  "diagnosed",
  "in_progress",
  "waiting_for_parts",
  "ready_for_delivery",
  "delivered",
  "cancelled",
];

export default function RepairActions({
  repairId,
  organizationId,
  currentStatus,
  products,
}: {
  repairId: string;
  organizationId: string;
  currentStatus: string;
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

  function handleProductSelect(productId: string) {
    setPartProductId(productId);
    const product = products.find((p) => p.id === productId);
    setPartCost(product ? product.purchase_price : 0);
  }

  async function handleAddPart() {
    if (!partProductId || partQuantity <= 0) {
      toast.error("Select a product and quantity.");
      return;
    }

    setPartLoading(true);
    try {
      await addRepairPart(supabase, {
        organizationId,
        repairId,
        productId: partProductId,
        quantity: partQuantity,
        cost: partCost,
      });
      setPartProductId("");
      setPartQuantity(1);
      setPartCost(0);
      toast.success("Part added.");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to add part.");
    } finally {
      setPartLoading(false);
    }
  }

  async function handleUpdateStatus() {
    setStatusLoading(true);
    try {
      await updateRepairStatus(supabase, {
        repairId,
        status: newStatus,
        note: statusNote || undefined,
      });
      setStatusNote("");
      toast.success("Status updated.");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to update status.");
    } finally {
      setStatusLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="bg-white rounded-2xl border p-4 space-y-3">
        <h2 className="font-semibold">Add Part</h2>
        <select
          value={partProductId}
          onChange={(e) => handleProductSelect(e.target.value)}
          className="w-full border rounded-lg p-2 text-sm"
        >
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.sku}) — stock: {p.stock}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            min="1"
            value={partQuantity}
            onChange={(e) => setPartQuantity(Number(e.target.value))}
            className="w-20 border rounded-lg p-2 text-sm"
          />
          <input
            type="number"
            step="0.01"
            value={partCost}
            onChange={(e) => setPartCost(Number(e.target.value))}
            className="flex-1 border rounded-lg p-2 text-sm"
          />
        </div>
        <button
          onClick={handleAddPart}
          disabled={partLoading}
          className="w-full bg-black text-white rounded-lg p-2 text-sm font-medium"
        >
          {partLoading ? "Adding..." : "Add Part"}
        </button>
      </div>

      <div className="bg-white rounded-2xl border p-4 space-y-3">
        <h2 className="font-semibold">Update Status</h2>
        <select
          value={newStatus}
          onChange={(e) => setNewStatus(e.target.value)}
          className="w-full border rounded-lg p-2 text-sm capitalize"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s} className="capitalize">
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <input
          value={statusNote}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder="Note (optional)"
          className="w-full border rounded-lg p-2 text-sm"
        />
        <button
          onClick={handleUpdateStatus}
          disabled={statusLoading}
          className="w-full bg-black text-white rounded-lg p-2 text-sm font-medium"
        >
          {statusLoading ? "Updating..." : "Update Status"}
        </button>
      </div>
    </div>
  );
}