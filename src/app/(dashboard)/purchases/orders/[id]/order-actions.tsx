"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { updatePOStatus } from "@/services/purchase-order.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import ConfirmDialog from "@/components/confirm-dialog";

export default function OrderActions({
  poId,
  status,
  hasBills,
}: {
  poId: string;
  status: string;
  hasBills: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function setStatus(next: string, message: string) {
    setLoading(true);
    try {
      await updatePOStatus(supabase, poId, next);
      toast.success(message);
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const secondary = "border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground";

  if (status === "received" || status === "billed" || status === "cancelled") return null;

  return (
    <div className="flex flex-wrap gap-2">
      {status === "draft" && (
        <button disabled={loading} onClick={() => setStatus("sent", "Order marked as ordered.")} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">
          Mark as Ordered
        </button>
      )}

      {(status === "sent" || status === "partially_received") && (
        <Link prefetch={false} href={`/purchases/orders/${poId}/bill`} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">
          Add Purchase Bill
        </Link>
      )}

      {status === "partially_received" && (
        <ConfirmDialog
          trigger={<button className={secondary}>Close Order (accept short receipt)</button>}
          title="Close this order?"
          description="The remaining pending quantities will not be expected any more. No stock changes."
          confirmLabel="Close Order"
          onConfirm={() => setStatus("received", "Order closed.")}
        />
      )}

      {(status === "draft" || status === "sent") && !hasBills && (
        <ConfirmDialog
          trigger={<button className="border border-red-300 text-red-600 rounded-md px-3 py-1.5 text-xs font-medium">Cancel Order</button>}
          title="Cancel this order?"
          description="The order will be marked cancelled. No stock or supplier balance changes."
          confirmLabel="Cancel Order"
          onConfirm={() => setStatus("cancelled", "Order cancelled.")}
        />
      )}
    </div>
  );
}