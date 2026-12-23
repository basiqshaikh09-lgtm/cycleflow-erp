"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createExpense } from "@/services/expense.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

const CATEGORY_OPTIONS = ["Fuel", "Electricity", "Rent", "Salary", "Maintenance", "Miscellaneous"];

export default function AddExpensePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [orgId, setOrgId] = useState<string | null>(null);
  // one key per form: pressing Save twice (or a slow network retry) saves only once
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    async function checkAccess() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }
      const id = await getMyActiveOrgId(supabase);
      if (!id) { setChecking(false); return; }
      setOrgId(id);
      const { data: membership } = await supabase
        .from("org_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("organization_id", id)
        .maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Expenses"));
      setChecking(false);
    }
    checkAccess();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    if (!orgId) {
      toast.error("No organization found.");
      return;
    }

    const form = new FormData(e.currentTarget);
    const amount = Number(form.get("amount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter an amount above zero.");
      return;
    }

    setLoading(true);
    try {
      await createExpense(supabase, {
        organizationId: orgId,
        category: form.get("category") as string,
        amount,
        expenseDate: form.get("expense_date") as string,
        paymentMethod: (form.get("payment_method") as string) || "cash",
        description: ((form.get("description") as string) || "").trim() || undefined,
        idempotencyKey,
      });
      toast.success("Expense recorded and added to the books.");
      router.push("/expenses");
      router.refresh();
    } catch (err: any) {
      const msg = String(err?.message ?? "");
      toast.error(msg.includes("expense date") ? "Choose a valid expense date (not in the future)." : getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs";

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have access to add expenses.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <Link prefetch={false} href="/expenses" className="text-xs text-brand">← Back to Expenses</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Add Expense</h1>
        <p className="text-muted-foreground text-xs">Saved together with its accounting entry (Expenses / Cash), dated on the expense date.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <label className="text-[10px] text-muted-foreground block">Category
          <select name="category" required className={input}>
            {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-[10px] text-muted-foreground block">Amount (₹)
          <input name="amount" type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="Amount" required className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground block">Date
          <input name="expense_date" type="date" defaultValue={today} max={today} required className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground block">Paid by
          <select name="payment_method" className={input}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank Transfer</option>
          </select>
        </label>
        <textarea name="description" placeholder="Description (optional)" maxLength={500} className={input} />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium disabled:opacity-50">
          {loading ? "Saving..." : "Save Expense"}
        </button>
      </form>
    </div>
  );
}
