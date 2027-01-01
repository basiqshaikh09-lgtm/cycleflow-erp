import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { fetchAll } from "@/lib/fetch-all";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Expenses")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Expenses.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // fetchAll reads page by page, so the total is right even past 1000 expenses
  const [{ data: expenses, count }, allExpenses] = await Promise.all([supabase
    .from("expenses")
    .select("*, expense_categories(name)", { count: "exact" })
    .eq("organization_id", org.id)
    .order("expense_date", { ascending: false }).order("id")
    .range(from, to), fetchAll<{ amount: number }>((f, t) =>
    supabase.from("expenses").select("id, amount").eq("organization_id", org.id).order("id").range(f, t)
  ).catch(() => [] as { amount: number }[])]);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const total = allExpenses.reduce((sum, e) => sum + Number(e.amount), 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Expenses</h1>
          <p className="text-muted-foreground text-xs">Total recorded: ₹{total.toFixed(0)}</p>
        </div>
        <Link prefetch={false} href="/expenses/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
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
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(e.expense_date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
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

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link prefetch={false} href={`/expenses?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link prefetch={false} href={`/expenses?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}