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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Expenses</h1>
          <p className="text-muted-foreground text-sm md:text-base">Total recorded: ₹{total.toFixed(2)}</p>
        </div>
        <Link href="/expenses/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + Add Expense
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!expenses || expenses.length === 0 ? (
          <p className="text-muted-foreground p-8">No expenses recorded yet. Click "Add Expense" to log your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Date</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Category</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Description</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Payment Method</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e: any) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="p-4 whitespace-nowrap text-foreground">{new Date(e.expense_date).toLocaleDateString()}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{e.expense_categories?.name ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{e.description ?? "—"}</td>
                    <td className="p-4 capitalize whitespace-nowrap text-foreground">{e.payment_method ?? "—"}</td>
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">₹{e.amount}</td>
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