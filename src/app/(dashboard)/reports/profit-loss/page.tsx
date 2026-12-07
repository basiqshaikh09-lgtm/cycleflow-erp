import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";

export default async function ProfitLossPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("subtotal, discount, taxable_value, total, written_off")
    .eq("organization_id", org.id)
    .eq("type", "invoice");

  const { data: invoiceItems } = await supabase
    .from("sales_invoice_items")
    .select("quantity, products(purchase_price), sales_invoices!inner(organization_id, type)")
    .eq("sales_invoices.organization_id", org.id)
    .eq("sales_invoices.type", "invoice");

  const { data: expenses } = await supabase
    .from("expenses")
    .select("amount, expense_categories(name)")
    .eq("organization_id", org.id);

  // Income excludes GST (it belongs to the government) and the written-off part of any bill.
  const totalRevenue = (invoices ?? []).reduce((sum, inv: any) => {
    const taxable = inv.taxable_value != null ? Number(inv.taxable_value) : Number(inv.subtotal) - Number(inv.discount);
    const total = Number(inv.total);
    const writtenOff = Number(inv.written_off ?? 0);
    return sum + taxable - (total > 0 ? (writtenOff * taxable) / total : 0);
  }, 0);

  const costOfGoodsSold = (invoiceItems ?? []).reduce((sum, item: any) => {
    return sum + item.quantity * Number(item.products?.purchase_price ?? 0);
  }, 0);
  const grossProfit = totalRevenue - costOfGoodsSold;

  const expensesByCategory: Record<string, number> = {};
  let totalExpenses = 0;
  for (const e of expenses ?? []) {
    const catName = (e.expense_categories as any)?.name ?? "Uncategorized";
    expensesByCategory[catName] = (expensesByCategory[catName] ?? 0) + Number(e.amount);
    totalExpenses += Number(e.amount);
  }
  const netProfit = grossProfit - totalExpenses;

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Profit &amp; Loss</h1>
        <p className="text-muted-foreground text-xs">All-time summary. Real invoices only, GST excluded from income, quotations and sales orders left out.</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3 text-xs">
        <div className="flex justify-between"><span className="text-muted-foreground">Sales (before GST, after discounts)</span><span className="font-medium text-foreground">{formatMoney(totalRevenue)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Cost of Goods Sold</span><span className="font-medium text-red-600">-{formatMoney(costOfGoodsSold)}</span></div>
        <div className="flex justify-between font-semibold text-sm border-t border-border pt-2 text-foreground"><span>Gross Profit</span><span>{formatMoney(grossProfit)}</span></div>

        <div className="border-t border-border pt-3">
          <p className="font-medium mb-1.5 text-foreground">Expenses by Category</p>
          {Object.entries(expensesByCategory).length === 0 ? (
            <p className="text-muted-foreground">No expenses recorded.</p>
          ) : (
            <div className="space-y-1">
              {Object.entries(expensesByCategory).map(([cat, amount]) => (
                <div key={cat} className="flex justify-between"><span className="text-muted-foreground">{cat}</span><span className="text-foreground">{formatMoney(amount)}</span></div>
              ))}
            </div>
          )}
          <div className="flex justify-between font-medium mt-2"><span className="text-foreground">Total Expenses</span><span className="text-red-600">-{formatMoney(totalExpenses)}</span></div>
        </div>

        <div className="flex justify-between text-base font-bold border-t border-border pt-3">
          <span className="text-foreground">Net Profit</span>
          <span className={netProfit >= 0 ? "text-green-600" : "text-red-600"}>{formatMoney(netProfit)}</span>
        </div>
      </div>
    </div>
  );
}