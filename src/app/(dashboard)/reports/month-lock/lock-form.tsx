"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { monthName } from "@/lib/month-lock";
import ConfirmDialog from "@/components/confirm-dialog";

export default function LockForm({ orgId, through, canUnlock, months }: { orgId: string; through: string | null; canUnlock: boolean; months: string[] }) {
  const router = useRouter();
  const open = months.filter((m) => !through || m > through);
  const earlier = months.filter((m) => through && m < through);
  const [target, setTarget] = useState(open[0] ?? "");
  const [back, setBack] = useState(earlier[0] ?? "none");
  const [reason, setReason] = useState("");

  async function save(date: string | null, why: string | null) {
    const { error } = await createClient().rpc("set_month_lock", { p_organization_id: orgId, p_through: date, p_reason: why });
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success(why === null ? `Locked up to ${monthName(date!)}.` : "Unlocked.");
    setReason("");
    router.refresh();
  }

  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-sm";
  return (
    <>
      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Lock</h2>
        {open.length === 0 ? (
          <p className="text-xs text-muted-foreground">Every finished month is already locked.</p>
        ) : (
          <>
            <label className="block text-xs text-muted-foreground space-y-1">
              <span>Lock everything up to the end of</span>
              <select value={open.includes(target) ? target : open[0]} onChange={(e) => setTarget(e.target.value)} className={input}>
                {open.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
            </label>
            <ConfirmDialog
              trigger={<button type="button" className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium">Lock</button>}
              title={`Lock everything up to ${monthName(open.includes(target) ? target : open[0])}?`}
              description="All earlier months are locked too. After this, only the owner can unlock them, and must give a reason."
              confirmLabel="Lock"
              onConfirm={() => save(open.includes(target) ? target : open[0], null)}
            />
          </>
        )}
      </div>

      {through && canUnlock && (
        <div className="bg-card border border-border rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Unlock</h2>
          <p className="text-xs text-muted-foreground">Only if something really must be corrected. Lock it again afterwards, and tell your accountant if GST was already filed.</p>
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>Keep locked up to the end of</span>
            <select value={earlier.includes(back) ? back : "none"} onChange={(e) => setBack(e.target.value)} className={input}>
              {earlier.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              <option value="none">Nothing (unlock all months)</option>
            </select>
          </label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason (required)" className={input} />
          <button type="button" disabled={reason.trim().length < 3} onClick={() => save(earlier.includes(back) ? back : null, reason.trim())} className="w-full border border-red-600 text-red-600 rounded-md p-2 text-sm font-medium disabled:opacity-50">Unlock</button>
        </div>
      )}
    </>
  );
}
