import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function ExpensesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: expenses } = await supabase
    .from("expenses")
    .select("*, expense_categories(name)")
    .eq("organization_id", org.id)
    .order("expense_date", { ascending: false });

  const total = (expenses ?? []).reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Expenses</h1>
          <p className="text-muted-foreground text-xs">Total recorded: ₹{total.toFixed(2)}</p>
        </div>
        <Link href="/expenses/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + Add Expense
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!expenses || expenses.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No expenses recorded yet. Click "Add Expense" to log your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Date</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Category</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Description</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Payment</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e: any) => (
                  <tr key={e.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(e.expense_date).toLocaleDateString()}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-foreground">{e.expense_categories?.name ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{e.description ?? "—"}</td>
                    <td className="px-3 py-1.5 capitalize whitespace-nowrap text-muted-foreground">{e.payment_method ?? "—"}</td>
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">₹{e.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}