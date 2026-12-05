import { getCurrentOrg } from "@/lib/get-current-org";

export default async function BalanceSheetPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: accounts } = await supabase.from("chart_of_accounts").select("*").eq("organization_id", org.id);
  const { data: lines } = await supabase
    .from("journal_entry_lines")
    .select("account_id, debit, credit, journal_entries!inner(organization_id)")
    .eq("journal_entries.organization_id", org.id);

  const balances: Record<string, number> = {};
  for (const line of lines ?? []) {
    balances[line.account_id] = (balances[line.account_id] ?? 0) + Number(line.debit) - Number(line.credit);
  }

  function sumByType(type: string) {
    return (accounts ?? []).filter((a) => a.type === type).reduce((sum, a) => sum + (balances[a.id] ?? 0), 0);
  }

  const assets = sumByType("asset");
  const liabilities = -sumByType("liability");
  const equity = -sumByType("equity");
  const revenue = -sumByType("revenue");
  const expenses = sumByType("expense");
  const retainedEarnings = revenue - expenses;
  const totalLiabilitiesAndEquity = liabilities + equity + retainedEarnings;

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Balance Sheet</h1>
        <p className="text-muted-foreground text-xs">Snapshot as of today</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-4 text-xs">
        <div>
          <h2 className="font-semibold mb-1.5 text-foreground">Assets</h2>
          <div className="flex justify-between font-medium border-t border-border pt-1.5 text-foreground"><span>Total Assets</span><span>₹{assets.toFixed(0)}</span></div>
        </div>

        <div>
          <h2 className="font-semibold mb-1.5 text-foreground">Liabilities</h2>
          <div className="flex justify-between"><span className="text-muted-foreground">Accounts Payable &amp; other liabilities</span><span className="text-foreground">₹{liabilities.toFixed(0)}</span></div>
        </div>

        <div>
          <h2 className="font-semibold mb-1.5 text-foreground">Equity</h2>
          <div className="flex justify-between"><span className="text-muted-foreground">Owner's Equity</span><span className="text-foreground">₹{equity.toFixed(0)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Retained Earnings</span><span className="text-foreground">₹{retainedEarnings.toFixed(0)}</span></div>
        </div>

        <div className="flex justify-between font-bold border-t border-border pt-3 text-foreground">
          <span>Liabilities + Equity</span>
          <span>₹{totalLiabilitiesAndEquity.toFixed(0)}</span>
        </div>

        {Math.abs(assets - totalLiabilitiesAndEquity) > 0.01 && (
          <p className="text-[11px] text-amber-600 bg-amber-50 rounded p-2">
            Note: Assets and Liabilities+Equity don't perfectly balance yet — expected early on since not every transaction type posts to the ledger (e.g. manual stock adjustments).
          </p>
        )}
      </div>
    </div>
  );
}