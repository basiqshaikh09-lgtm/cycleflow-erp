"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { problemText } from "@/lib/offline-bill";

export default function AttentionActions({ id, canDrop }: { id: string; canDrop: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [reason, setReason] = useState("");

  async function retry() {
    setBusy(true);
    const { data, error } = await createClient().rpc("retry_offline_bill", { p_id: id });
    setBusy(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    if (data?.status === "posted") toast.success(`Saved as ${data.invoice_number}.`);
    else toast.error(problemText(data?.problem));
    router.refresh();
  }

  async function drop(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await createClient().rpc("drop_offline_bill", { p_id: id, p_reason: reason.trim() });
    setBusy(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Removed.");
    router.refresh();
  }

  const small = "rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground disabled:opacity-50";
  return dropping ? (
    <form onSubmit={drop} className="space-y-2">
      <p className="text-foreground">Remove this sale? No bill will be made. Do this only if the sale did not happen or was billed again.</p>
      <div className="flex gap-2">
        <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason (required)" aria-label="Reason" className="min-w-0 flex-1 border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={busy || reason.trim().length < 3} className="rounded-md bg-red-600 px-3 text-xs font-medium text-white disabled:opacity-50">Remove</button>
        <button type="button" onClick={() => setDropping(false)} className={small}>Back</button>
      </div>
    </form>
  ) : (
    <div className="flex gap-2">
      <button type="button" onClick={retry} disabled={busy} className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-brand-foreground disabled:opacity-50">{busy ? "..." : "Try again"}</button>
      {canDrop && <button type="button" onClick={() => setDropping(true)} disabled={busy} className={small}>Remove</button>}
    </div>
  );
}
