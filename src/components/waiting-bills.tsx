"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { dueOf, type OfflineBill } from "@/lib/offline-bill";
import OfflineSlip from "@/components/offline-slip";

// Bills on this computer that are not uploaded yet, to look at or print again.
export default function WaitingBills({ bills }: { bills: OfflineBill[] }) {
  const [shown, setShown] = useState<OfflineBill | null>(null);
  if (bills.length === 0) return null;
  return (
    <>
      <details className="bg-card border border-border rounded-lg p-3">
        <summary className="text-xs font-medium text-foreground cursor-pointer">{bills.length === 1 ? "1 bill is" : `${bills.length} bills are`} waiting on this computer</summary>
        <p className="mt-1 text-[11px] text-muted-foreground">They upload by themselves when the internet is back. Until then, don&apos;t clear this browser&apos;s history or data.</p>
        <ul className="mt-2 divide-y divide-border">
          {bills.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2 text-xs">
              <div className="min-w-0">
                <p className="text-foreground">{b.slipNo} · {b.newCustomer?.name ?? b.customerName ?? "Walk-in"}</p>
                <p className="text-[11px] text-muted-foreground">{new Date(b.madeAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{dueOf(b) > 0 ? ` · ${formatMoney(dueOf(b))} to pay later` : ""}</p>
              </div>
              <div className="flex items-center gap-3 whitespace-nowrap">
                <span className="font-medium text-foreground">{formatMoney(b.total)}</span>
                <button type="button" onClick={() => setShown(b)} className="text-brand">Slip</button>
              </div>
            </li>
          ))}
        </ul>
      </details>
      {shown && <OfflineSlip bill={shown} onClose={() => setShown(null)} closeLabel="Close" />}
    </>
  );
}
