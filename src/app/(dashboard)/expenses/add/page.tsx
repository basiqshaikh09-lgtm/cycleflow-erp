"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createExpense, getOrCreateCategory } from "@/services/expense.service";
import { postExpenseEntry } from "@/services/accounting.service";

const CATEGORY_OPTIONS = ["Fuel", "Electricity", "Rent", "Salary", "Maintenance", "Miscellaneous"];

export default function AddExpensePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Please login first."); setLoading(false); return; }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) { toast.error("No organization found."); setLoading(false); return; }

    try {
      const categoryName = form.get("category") as string;
      const category = await getOrCreateCategory(org.id, categoryName);
      const amount = Number(form.get("amount"));

      const { data: newExpense, error } = await createExpense({
        organization_id: org.id, category_id: category.id, amount,
        description: (form.get("description") as string) || undefined,
        expense_date: form.get("expense_date") as string,
        payment_method: (form.get("payment_method") as string) || undefined,
        created_by: user.id,
      });

      if (error) throw error;

      try {
        await postExpenseEntry(supabase, org.id, newExpense.id, amount);
      } catch (err) {
        console.error("Accounting entry failed for expense:", err);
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

  const today = new Date().toISOString().split("T")[0];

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