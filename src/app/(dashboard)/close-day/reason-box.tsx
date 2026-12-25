"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

export default function ReasonBox({ countId, saved, onSaved }: { countId: string; saved?: string | null; onSaved?: (reason: string) => void }) {
  const router = useRouter();
  const [text, setText] = useState(saved ?? "");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const reason = text.trim();
    if (busy || !reason) return;
    setBusy(true);
    const { error } = await createClient().rpc("set_cash_count_reason", { p_count_id: countId, p_reason: reason });
    setBusy(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Reason saved.");
    onSaved?.(reason);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex gap-2">
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Write a reason, if you know it" aria-label="Reason" className="min-w-0 flex-1 border border-border bg-background text-foreground rounded-md p-2 text-sm" />
      <button type="submit" disabled={busy || !text.trim()} className="border border-border rounded-md px-3 text-xs font-medium text-foreground disabled:opacity-50">{busy ? "..." : "Save"}</button>
    </form>
  );
}
