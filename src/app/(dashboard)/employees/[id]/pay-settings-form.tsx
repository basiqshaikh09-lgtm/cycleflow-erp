"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";

export default function PaySettingsForm({ employeeId, payType, payRate }: { employeeId: string; payType: string; payRate: number }) {
  const router = useRouter();
  const supabase = createClient();
  const [editing, setEditing] = useState(payRate <= 0);
  const [type, setType] = useState(payType);
  const [rate, setRate] = useState(payRate > 0 ? String(payRate) : "");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(rate);
    if (!Number.isFinite(value) || value < 0) { toast.error("Enter a valid amount."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("set_employee_pay", { p_employee_id: employeeId, p_pay_type: type, p_pay_rate: value });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Pay saved.");
    setEditing(false);
    router.refresh();
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  if (!editing) {
    return (
      <div className="bg-card border border-border rounded-lg p-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] text-muted-foreground">Pay</p>
          <p className="text-sm font-semibold text-foreground">{formatMoney(payRate)} {payType === "daily" ? "per day" : "per month"}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Change</button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="bg-card border border-border rounded-lg p-3 space-y-2">
      <p className="text-sm font-semibold text-foreground">Pay</p>
      <div className="grid grid-cols-2 gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} className={input}>
          <option value="monthly">Monthly salary</option>
          <option value="daily">Daily wage</option>
        </select>
        <input type="number" inputMode="decimal" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={type === "daily" ? "₹ per day" : "₹ per month"} className={input} required />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="flex-1 bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium disabled:opacity-60">{saving ? "Saving..." : "Save pay"}</button>
        {payRate > 0 && <button type="button" onClick={() => setEditing(false)} className="border border-border rounded-md px-3 text-xs text-foreground">Cancel</button>}
      </div>
    </form>
  );
}
