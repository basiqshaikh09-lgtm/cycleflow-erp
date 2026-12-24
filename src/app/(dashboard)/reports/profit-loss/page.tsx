import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { parseRange, tallyPresets } from "@/lib/tally-export";

const FINANCIAL_ROLES = ["owner", "admin", "manager", "accountant"];
const num = (v: unknown) => Number(v ?? 0);

type Pl = {
  invoice_count: number;
  sales: number; // after returns
  returns: number;
  cogs: number;
  expenses: { name: string; amount: number }[];
  expenses_total: number;
};

export default async function ProfitLossPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; all?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Reports") || typeof role !== "string" || !FINANCIAL_ROLES.includes(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see Profit &amp; Loss.</p>
      </div>
    );
  }

  const params = await searchParams;
  const today = todayIST();
  const presets = tallyPresets(today);

  // No dates chosen = everything so far (this is how the page always behaved).
  const range = parseRange(params.from, params.to);
  const showAll = !range;
  const rangeWasBad = Boolean(params.from || params.to) && !range;

  const { data, error } = await supabase.rpc("get_profit_loss", {
    p_organization_id: org.id,
    p_from: range ? range.from : null,
    p_to: range ? range.to : null,
  });
  if (error) console.error("Profit & loss failed:", error.message);
  const pl = (data ?? null) as Pl | null;

  // the database already gives sales AFTER returns; add them back only to show both lines
  const returns = num(pl?.returns);
  const netSales = num(pl?.sales);
  const grossSales = netSales + returns;
  const cogs = num(pl?.cogs);
  const grossProfit = netSales - cogs;
  const expenses = pl?.expenses ?? [];
  const totalExpenses = num(pl?.expenses_total);
  const netProfit = grossProfit - totalExpenses;

  const linkClass = "border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground";

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Profit &amp; Loss</h1>
        <p className="text-muted-foreground text-xs">
          {showAll ? "All time." : `${range!.from} to ${range!.to}.`} Real invoices only. GST is not counted as income, returns are taken off, and quotations and sales orders are left out.
        </p>
      </div>

      <form method="get" className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted-foreground space-y-1 block">
            <span>From</span>
            <input type="date" name="from" defaultValue={range?.from ?? ""} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
          <label className="text-xs text-muted-foreground space-y-1 block">
            <span>To</span>
            <input type="date" name="to" defaultValue={range?.to ?? ""} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="submit" className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium">Show</button>
          <Link prefetch={false} href="/reports/profit-loss" className={linkClass}>All time</Link>
          <Link prefetch={false} href={`/reports/profit-loss?from=${presets.thisMonth.from}&to=${presets.thisMonth.to}`} className={linkClass}>This month</Link>
          <Link prefetch={false} href={`/reports/profit-loss?from=${presets.lastMonth.from}&to=${presets.lastMonth.to}`} className={linkClass}>Last month</Link>
          <Link prefetch={false} href={`/reports/profit-loss?from=${presets.thisFinancialYear.from}&to=${presets.thisFinancialYear.to}`} className={linkClass}>This financial year</Link>
        </div>
        {rangeWasBad && <p className="text-xs text-red-600">Those dates were not valid (the period can be up to about a year). Showing all time instead.</p>}
      </form>

      {error && <div className="bg-card border border-border rounded-lg p-4"><p className="text-xs text-red-600">Could not load Profit &amp; Loss. Please try again.</p></div>}

      <div className="bg-card border border-border rounded-lg p-5 space-y-3 text-xs">
        <div className="flex justify-between"><span className="text-muted-foreground">Sales (before GST, after discounts) &mdash; {num(pl?.invoice_count)} invoice(s)</span><span className="font-medium text-foreground">{formatMoney(grossSales)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Sales returns</span><span className="font-medium text-red-600">-{formatMoney(returns)}</span></div>
        <div className="flex justify-between border-t border-border pt-2"><span className="text-foreground">Net sales</span><span className="font-medium text-foreground">{formatMoney(netSales)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Cost of goods sold (returned goods taken back)</span><span className="font-medium text-red-600">-{formatMoney(cogs)}</span></div>
        <div className="flex justify-between font-semibold text-sm border-t border-border pt-2 text-foreground"><span>Gross profit</span><span>{formatMoney(grossProfit)}</span></div>

        <div className="border-t border-border pt-3">
          <p className="font-medium mb-1.5 text-foreground">Expenses by category</p>
          {expenses.length === 0 ? (
            <p className="text-muted-foreground">No expenses recorded.</p>
          ) : (
            <div className="space-y-1">
              {expenses.map((e) => (
                <div key={e.name} className="flex justify-between"><span className="text-muted-foreground">{e.name}</span><span className="text-foreground">{formatMoney(e.amount)}</span></div>
              ))}
            </div>
          )}
          <div className="flex justify-between font-medium mt-2"><span className="text-foreground">Total expenses</span><span className="text-red-600">-{formatMoney(totalExpenses)}</span></div>
        </div>

        <div className="flex justify-between text-base font-bold border-t border-border pt-3">
          <span className="text-foreground">Net profit</span>
          <span className={netProfit >= 0 ? "text-green-600" : "text-red-600"}>{formatMoney(netProfit)}</span>
        </div>
        <p className="text-muted-foreground">Cost is each item&apos;s purchase price saved at the moment it was sold, so later price changes do not change past profit.</p>
      </div>
    </div>
  );
}
