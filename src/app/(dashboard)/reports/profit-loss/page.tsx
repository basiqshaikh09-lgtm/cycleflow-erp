import { getCurrentOrg } from "@/lib/get-current-org";

export default async function ProfitLossPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("total")
    .eq("organization_id", org.id);

  const { data: invoiceItems } = await supabase
    .from("sales_invoice_items")
    .select("quantity, product_id, products(purchase_price, organization_id)")
    .eq("products.organization_id", org.id);

  const { data: expenses } = await supabase
    .from("expenses")
    .select("amount, expense_categories(name)")
    .eq("organization_id", org.id);

  const totalRevenue = (invoices ?? []).reduce(
    (sum, inv) => sum + Number(inv.total),
    0
  );

  const costOfGoodsSold = (invoiceItems ?? []).reduce((sum, item: any) => {
    const cost = item.products?.purchase_price ?? 0;
    return sum + item.quantity * Number(cost);
  }, 0);

  const grossProfit = totalRevenue - costOfGoodsSold;

  const expensesByCategory: Record<string, number> = {};
  let totalExpenses = 0;
  for (const e of expenses ?? []) {
    const catName = (e.expense_categories as any)?.name ?? "Uncategorized";
    expensesByCategory[catName] =
      (expensesByCategory[catName] ?? 0) + Number(e.amount);
    totalExpenses += Number(e.amount);
  }

  const netProfit = grossProfit - totalExpenses;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Profit &amp; Loss</h1>
        <p className="text-slate-500">All-time summary for your organization.</p>
      </div>

      <div className="bg-white rounded-2xl border p-8 space-y-4">
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">Total Revenue (Sales)</span>
          <span className="font-medium">₹{totalRevenue.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-500">Cost of Goods Sold</span>
          <span className="font-medium text-red-600">
            -₹{costOfGoodsSold.toFixed(2)}
          </span>
        </div>
        <div className="flex justify-between text-base font-semibold border-t pt-3">
          <span>Gross Profit</span>
          <span>₹{grossProfit.toFixed(2)}</span>
        </div>

        <div className="border-t pt-4">
          <p className="text-sm font-medium mb-2">Expenses by Category</p>
          {Object.entries(expensesByCategory).length === 0 ? (
            <p className="text-slate-500 text-sm">No expenses recorded.</p>
          ) : (
            <div className="space-y-1">
              {Object.entries(expensesByCategory).map(([cat, amount]) => (
                <div key={cat} className="flex justify-between text-sm">
                  <span className="text-slate-500">{cat}</span>
                  <span>₹{amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-between text-sm font-medium mt-2">
            <span>Total Expenses</span>
            <span className="text-red-600">-₹{totalExpenses.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex justify-between text-lg font-bold border-t pt-4">
          <span>Net Profit</span>
          <span className={netProfit >= 0 ? "text-green-600" : "text-red-600"}>
            ₹{netProfit.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}