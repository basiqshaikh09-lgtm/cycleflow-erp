"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";

export default function BalancesForm({ orgId, today, saved, asOn, cash, bank, stock, suggestedStock, productsWithoutCost }: {
  orgId: string; today: string; saved: boolean; asOn: string; cash: number; bank: number; stock: number; suggestedStock: number; productsWithoutCost: number;
}) {
  const router = useRouter();
  const show = (n: number) => (saved || n !== 0 ? String(n) : "");
  const [date, setDate] = useState(asOn);
  const [form, setForm] = useState({ cash: show(cash), bank: show(bank), stock: show(stock) });
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const n = { cash: Number(form.cash || 0), bank: Number(form.bank || 0), stock: Number(form.stock || 0) };
    if (![n.cash, n.bank, n.stock].every(Number.isFinite) || n.cash < 0 || n.stock < 0) { toast.error("Cash and stock can't be minus."); return; }
    setSaving(true);
    const { error } = await createClient().rpc("save_opening_balances", {
      p_organization_id: orgId, p_as_on: date, p_cash: n.cash, p_bank: n.bank, p_stock_value: n.stock,
    });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Opening balances saved.");
    router.refresh();
  }

  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-sm";
  const field = (key: "cash" | "bank" | "stock", label: string, hint: string) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <input type="number" inputMode="decimal" step="0.01" min={key === "bank" ? undefined : 0} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} placeholder="0" className={input} />
      <span className="block text-[11px] text-muted-foreground">{hint}</span>
    </label>
  );

  return (
    <form onSubmit={save} className="bg-card border border-border rounded-lg p-4 space-y-3">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-foreground">Date you started using CycleFlow</span>
        <input type="date" required value={date} max={today} onChange={(e) => setDate(e.target.value)} className={input} />
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {field("cash", "Cash in hand (₹)", "Money in the drawer that morning")}
        {field("bank", "Bank balance (₹)", "From your bank statement. Type a minus if overdrawn")}
      </div>
      {field("stock", "Value of stock (₹)", "At purchase price, before GST")}
      <div className="rounded-md bg-muted p-2.5 text-xs text-muted-foreground space-y-1.5">
        <p>Add all your products with their opening stock and purchase price first. From them, the stock value works out to <b className="text-foreground">{formatMoney(suggestedStock)}</b>.</p>
        {productsWithoutCost > 0 && <p className="text-amber-600">{productsWithoutCost} product(s) in stock have no purchase price, so the figure is too low. Fill those in first.</p>}
        <button type="button" onClick={() => setForm({ ...form, stock: String(suggestedStock) })} className="border border-border rounded-md px-2.5 py-1 text-xs text-foreground bg-background">Use {formatMoney(suggestedStock)}</button>
      </div>
      <button type="submit" disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-60">
        {saving ? "Saving..." : saved ? "Save changes" : "Save"}
      </button>
    </form>
  );
}
