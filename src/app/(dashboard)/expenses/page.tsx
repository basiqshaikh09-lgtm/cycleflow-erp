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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Expenses</h1>
          <p className="text-slate-500">
            Total recorded: ₹{total.toFixed(2)}
          </p>
        </div>

        <Link
          href="/expenses/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          + Add Expense
        </Link>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!expenses || expenses.length === 0 ? (
          <p className="text-slate-600 p-8">
            No expenses recorded yet. Click "Add Expense" to log your first one.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Date</th>
                <th className="p-4">Category</th>
                <th className="p-4">Description</th>
                <th className="p-4">Payment Method</th>
                <th className="p-4">Amount</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e: any) => (
                <tr key={e.id} className="border-t">
                  <td className="p-4">
                    {new Date(e.expense_date).toLocaleDateString()}
                  </td>
                  <td className="p-4">{e.expense_categories?.name ?? "—"}</td>
                  <td className="p-4">{e.description ?? "—"}</td>
                  <td className="p-4 capitalize">{e.payment_method ?? "—"}</td>
                  <td className="p-4 font-medium">₹{e.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}