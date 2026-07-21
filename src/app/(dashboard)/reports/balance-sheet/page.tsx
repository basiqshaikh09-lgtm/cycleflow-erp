import { getCurrentOrg } from "@/lib/get-current-org";

export default async function BalanceSheetPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: accounts } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .eq("organization_id", org.id);

  const { data: lines } = await supabase
    .from("journal_entry_lines")
    .select("account_id, debit, credit, journal_entries!inner(organization_id)")
    .eq("journal_entries.organization_id", org.id);

  const balances: Record<string, number> = {};
  for (const line of lines ?? []) {
    balances[line.account_id] =
      (balances[line.account_id] ?? 0) + Number(line.debit) - Number(line.credit);
  }

  function sumByType(type: string) {
    return (accounts ?? [])
      .filter((a) => a.type === type)
      .reduce((sum, a) => sum + (balances[a.id] ?? 0), 0);
  }

  const assets = sumByType("asset");
  const liabilities = -sumByType("liability");
  const equity = -sumByType("equity");
  const revenue = -sumByType("revenue");
  const expenses = sumByType("expense");
  const retainedEarnings = revenue - expenses;

  const totalLiabilitiesAndEquity = liabilities + equity + retainedEarnings;

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Balance Sheet</h1>
        <p className="text-slate-500">Snapshot as of today.</p>
      </div>

      <div className="bg-white rounded-2xl border p-8 space-y-6">
        <div>
          <h2 className="font-semibold mb-2">Assets</h2>
          <div className="flex justify-between text-sm font-medium border-t pt-2">
            <span>Total Assets</span>
            <span>₹{assets.toFixed(2)}</span>
          </div>
        </div>

        <div>
          <h2 className="font-semibold mb-2">Liabilities</h2>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Accounts Payable & other liabilities</span>
            <span>₹{liabilities.toFixed(2)}</span>
          </div>
        </div>

        <div>
          <h2 className="font-semibold mb-2">Equity</h2>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Owner's Equity</span>
            <span>₹{equity.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Retained Earnings</span>
            <span>₹{retainedEarnings.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex justify-between font-bold border-t pt-4">
          <span>Liabilities + Equity</span>
          <span>₹{totalLiabilitiesAndEquity.toFixed(2)}</span>
        </div>

        {Math.abs(assets - totalLiabilitiesAndEquity) > 0.01 && (
          <p className="text-xs text-amber-600 bg-amber-50 rounded p-2">
            Note: Assets and Liabilities+Equity don't perfectly balance yet —
            this is expected early on since not every transaction type posts
            to the ledger yet (e.g. manual stock adjustments).
          </p>
        )}
      </div>
    </div>
  );
}