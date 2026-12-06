"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createExpense, getOrCreateCategory } from "@/services/expense.service";
import { postExpenseEntry } from "@/services/accounting.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";

const CATEGORY_OPTIONS = ["Fuel", "Electricity", "Rent", "Salary", "Maintenance", "Miscellaneous"];

export default function AddExpensePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    async function checkAccess() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }
      const orgId = await getMyActiveOrgId(supabase);
      if (!orgId) { setChecking(false); return; }
      const { data: membership } = await supabase
        .from("org_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("organization_id", orgId)
        .maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Expenses"));
      setChecking(false);
    }
    checkAccess();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();

    try {
      const categoryName = form.get("category") as string;
      const category = await getOrCreateCategory(orgId, categoryName);
      const amount = Number(form.get("amount"));

      const { data: newExpense, error } = await createExpense({
        organization_id: orgId,
        category_id: category.id,
        amount,
        description: (form.get("description") as string) || undefined,
        expense_date: form.get("expense_date") as string,
        payment_method: (form.get("payment_method") as string) || undefined,
        created_by: user?.id,
      });

      if (error) throw error;

      try {
        await postExpenseEntry(supabase, orgId, newExpense.id, amount);
      } catch (err: any) {
        console.error("Accounting entry failed for expense:", err);
        await supabase.from("accounting_failures").insert({
          organization_id: orgId,
          reference_type: "expense",
          reference_id: newExpense.id,
          error_message: err?.message ?? "Unknown accounting error",
        });
      }

      toast.success("Expense recorded.");
      router.push("/expenses");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to save expense.");
    } finally {
      setLoading(false);
    }
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to add expenses.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Expense</h1>
        <p className="text-muted-foreground text-xs">Log a business expense</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <select name="category" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input name="amount" type="number" step="0.01" placeholder="Amount" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="expense_date" type="date" defaultValue={today} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <select name="payment_method" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="card">Card</option>
          <option value="bank_transfer">Bank Transfer</option>
        </select>
        <textarea name="description" placeholder="Description (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Expense"}
        </button>
      </form>
    </div>
  );
}