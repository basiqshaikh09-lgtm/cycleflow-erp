"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { MOVE_KINDS, coinsAmount, formatCash, moveKind } from "@/lib/cash-count";
import ConfirmDialog from "@/components/confirm-dialog";

export interface CashMove { id: string; kind: string; amount: number; note: string | null; at: string; name: string | null; can_cancel: boolean }

export default function CashMoved({ orgId, moves, office }: { orgId: string; moves: CashMove[]; office: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>(MOVE_KINDS[0].value);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // pressing Save twice (or a slow network retry) saves only once
  const [key, setKey] = useState(() => crypto.randomUUID());
  const value = coinsAmount(amount);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !value) return;
    setBusy(true);
    const { error } = await createClient().rpc("record_cash_move", { p_organization_id: orgId, p_kind: kind, p_amount: value, p_note: note.trim() || null, p_idempotency_key: key });
    setBusy(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Saved.");
    setKey(crypto.randomUUID());
    setAmount("");
    setNote("");
    setOpen(false);
    router.refresh();
  }

  async function cancel(id: string) {
    const { error } = await createClient().rpc("cancel_cash_move", { p_move_id: id });
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Cancelled.");
    router.refresh();
  }

  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-sm";
  return (
    <section className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">1. Did any cash move?</h2>
          <p className="text-xs text-muted-foreground">Cash put in the bank, taken by the owner, or received for a repair. Enter it before you count.</p>
        </div>
        {!open && <button type="button" onClick={() => setOpen(true)} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground whitespace-nowrap">+ Add</button>}
      </div>

      {open && (
        <form onSubmit={save} className="space-y-2 border border-border rounded-md p-3">
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>What happened?</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={input}>
              {MOVE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>Amount (₹)</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoComplete="off" className={input} />
          </label>
          <label className="block text-xs text-muted-foreground space-y-1">
            <span>Note (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={input} />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !value} className="flex-1 bg-brand text-brand-foreground rounded-md p-2 text-sm font-medium disabled:opacity-50">{busy ? "Saving..." : "Save"}</button>
            <button type="button" onClick={() => setOpen(false)} className="border border-border rounded-md px-4 text-sm text-foreground">Close</button>
          </div>
        </form>
      )}

      {moves.length > 0 && (
        <ul className="divide-y divide-border border border-border rounded-md">
          {moves.map((m) => {
            const k = moveKind(m.kind);
            return (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-foreground">{k.label}</p>
                  <p className="text-[11px] text-muted-foreground break-words">{[m.name, m.note].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <span className="font-medium text-foreground">{k.out ? "-" : "+"}{formatCash(m.amount)}</span>
                  {m.can_cancel && (
                    <ConfirmDialog
                      trigger={<button type="button" className="text-red-600">Cancel</button>}
                      title="Cancel this entry?"
                      description={`${k.label}: ${formatCash(m.amount)}. It will no longer count.`}
                      confirmLabel="Cancel entry"
                      onConfirm={() => cancel(m.id)}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] text-muted-foreground">
        {office
          ? <>Cash spent on tea, petrol and so on goes in <Link prefetch={false} href="/expenses/add" className="text-brand">Expenses</Link>.</>
          : "If cash was spent on something like tea or petrol, tell the owner, so it is entered in Expenses."}
      </p>
    </section>
  );
}
