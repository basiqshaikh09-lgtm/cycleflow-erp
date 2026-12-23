"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney, roundMoney } from "@/lib/money";

export default function PaymentForm({ orgId, employeeId, today, month, advancesToCut }: {
  orgId: string; employeeId: string; today: string; month: string; advancesToCut: number;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [kind, setKind] = useState<"salary" | "advance" | "bonus">("salary");
  const [amount, setAmount] = useState("");
  const [payDate, setPayDate] = useState(today);
  const [forMonth, setForMonth] = useState(month);
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [cutAdvances, setCutAdvances] = useState(true);
  const [saving, setSaving] = useState(false);
  // one key per payment: pressing Pay twice (or a slow network retry) pays only once
  const [key, setKey] = useState(() => crypto.randomUUID());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const value = roundMoney(Number(amount));
    if (!Number.isFinite(value) || value <= 0) { toast.error("Enter an amount above zero."); return; }
    if (payDate > today) { toast.error("The date can't be in the future."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("record_employee_payment", {
      p_organization_id: orgId,
      p_employee_id: employeeId,
      p_kind: kind,
      p_amount: value,
      p_pay_date: payDate,
      p_payment_method: method,
      p_for_month: kind === "salary" ? `${forMonth}-01` : null,
      p_note: note.trim() || null,
      p_cut_advances: kind === "salary" ? cutAdvances : false,
      p_idempotency_key: key,
    });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success(`${kind === "salary" ? "Salary" : kind === "advance" ? "Advance" : "Bonus"} of ${formatMoney(value)} saved.`);
    setAmount(""); setNote(""); setKey(crypto.randomUUID());
    router.refresh();
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <form onSubmit={submit} className="bg-card border border-border rounded-lg p-3 space-y-2">
      <p className="text-sm font-semibold text-foreground">Record a payment</p>
      <div className="grid grid-cols-3 gap-1.5">
        {(["salary", "advance", "bonus"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`border rounded-md py-2 text-xs font-medium ${kind === k ? "bg-brand text-brand-foreground border-brand" : "border-border text-foreground bg-background"}`}>
            {k === "salary" ? "Salary" : k === "advance" ? "Advance" : "Bonus"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <input type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount paid (₹)" className={input} required />
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={input}>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank_transfer">Bank transfer</option>
          <option value="card">Card</option>
        </select>
        <label className="text-[11px] text-muted-foreground space-y-0.5">
          <span>Paid on</span>
          <input type="date" value={payDate} max={today} onChange={(e) => setPayDate(e.target.value)} className={input} required />
        </label>
        {kind === "salary" ? (
          <label className="text-[11px] text-muted-foreground space-y-0.5">
            <span>Salary for month</span>
            <input type="month" value={forMonth} max={today.slice(0, 7)} onChange={(e) => setForMonth(e.target.value)} className={input} required />
          </label>
        ) : <div />}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={kind === "bonus" ? "Note, e.g. sales bonus 24 Dec" : "Note (optional)"} className={input} />

      {kind === "salary" && advancesToCut > 0 && (
        <label className="flex items-start gap-2 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 p-2 text-xs text-amber-900 dark:text-amber-200">
          <input type="checkbox" checked={cutAdvances} onChange={(e) => setCutAdvances(e.target.checked)} className="mt-0.5" />
          <span>{formatMoney(advancesToCut)} was already given as advance. Enter only the balance you pay now; the advance will be marked as cut from this salary.</span>
        </label>
      )}
      {kind === "advance" && <p className="text-[11px] text-muted-foreground">The advance is shown as "not yet cut" until you pay a salary.</p>}

      <button type="submit" disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-60">
        {saving ? "Saving..." : "Save payment"}
      </button>
    </form>
  );
}
