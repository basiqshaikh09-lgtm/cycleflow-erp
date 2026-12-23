"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

export default function CancelPaymentButton({ paymentId, label }: { paymentId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (reason.trim().length < 3) { toast.error("Write a short reason."); return; }
    setSaving(true);
    const { error } = await createClient().rpc("cancel_employee_payment", { p_payment_id: paymentId, p_reason: reason.trim() });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success(`${label} cancelled. If the amount was wrong, record the right one now.`);
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-[11px] text-red-600 underline">Cancel</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Cancel payment">
          <form onSubmit={confirm} className="bg-card border border-border rounded-lg p-4 w-full max-w-sm space-y-3">
            <div>
              <h3 className="font-semibold text-sm text-foreground">Cancel this payment?</h3>
              <p className="text-xs text-muted-foreground mt-1">{label}. It is removed from Expenses and the money goes back to Cash or Bank in your books. It stays in this history as Cancelled. If you already sent this month to your accountant or Tally, tell them.</p>
            </div>
            <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason, e.g. typed the wrong amount" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-xs rounded-md border border-border text-foreground">Keep it</button>
              <button type="submit" disabled={saving} className="px-3 py-1.5 text-xs rounded-md bg-red-600 text-white disabled:opacity-60">{saving ? "Cancelling..." : "Cancel payment"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
