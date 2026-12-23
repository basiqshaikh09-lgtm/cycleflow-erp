"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";
import ConfirmDialog from "@/components/confirm-dialog";

export interface Party { id: string; name: string; phone: string | null }
export interface Due { id: string; number: string; name: string; total: number; paid: number; due: number }

export default function DuesSection({ orgId, kind, title, hint, parties, dues }: {
  orgId: string; kind: "customer" | "supplier"; title: string; hint: string; parties: Party[]; dues: Due[];
}) {
  const router = useRouter();
  const [party, setParty] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const total = dues.reduce((s, d) => s + Number(d.due), 0);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!party) { toast.error(`Choose a ${kind}.`); return; }
    if (!(value > 0)) { toast.error("Enter an amount above zero."); return; }
    setSaving(true);
    const { error } = await createClient().rpc("add_opening_due", { p_organization_id: orgId, p_kind: kind, p_party_id: party, p_amount: value });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Added.");
    setParty(""); setAmount("");
    router.refresh();
  }

  async function remove(d: Due) {
    const { error } = await createClient().rpc("remove_opening_due", { p_organization_id: orgId, p_kind: kind, p_id: d.id });
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Removed.");
    router.refresh();
  }

  const input = "min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-sm text-foreground">{title}</h2>
          <p className="text-[11px] text-muted-foreground">{hint}</p>
        </div>
        <p className="text-sm font-semibold text-foreground whitespace-nowrap">{formatMoney(total)}</p>
      </div>

      {parties.length === 0 ? (
        <p className="text-xs text-muted-foreground">Add your {kind}s first, then come back here.</p>
      ) : (
        <form onSubmit={add} className="grid grid-cols-[1fr_7rem_auto] gap-2">
          <select value={party} onChange={(e) => setParty(e.target.value)} className={input} aria-label={kind}>
            <option value="">Choose {kind}</option>
            {parties.map((p) => <option key={p.id} value={p.id}>{p.name}{p.phone ? ` (${p.phone})` : ""}</option>)}
          </select>
          <input type="number" inputMode="decimal" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" className={input} aria-label="Amount" />
          <button type="submit" disabled={saving} className="bg-brand text-brand-foreground rounded-md px-3 text-xs font-medium disabled:opacity-60">{saving ? "..." : "Add"}</button>
        </form>
      )}

      {dues.length > 0 && (
        <div className="divide-y divide-border border border-border rounded-md">
          {dues.map((d) => (
            <div key={d.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="text-foreground truncate">{d.name}</p>
                <p className="text-[11px] text-muted-foreground">{d.number}{Number(d.paid) > 0 ? ` · ${formatMoney(d.paid)} already paid` : ""}</p>
              </div>
              <div className="flex items-center gap-3 whitespace-nowrap">
                <span className="font-medium text-foreground">{formatMoney(d.due)}</span>
                {Number(d.paid) === 0 && (
                  <ConfirmDialog
                    trigger={<button type="button" className="text-red-600 underline text-[11px]">Remove</button>}
                    title={`Remove ${d.name}'s opening balance?`}
                    description={`${formatMoney(d.total)} will be taken off. You can enter the right amount after that.`}
                    confirmLabel="Remove"
                    onConfirm={() => remove(d)}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
