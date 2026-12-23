import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";
import { isFinancialRole, netBalance, toAccountBalances, type AccountBalance } from "@/lib/report-access";

// Balances added up inside the database (get_account_balances): no 1000-row limit.
export default async function BalanceSheetPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!isFinancialRole(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the Balance Sheet.</p>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("get_account_balances", { p_organization_id: org.id });
  const accounts = toAccountBalances(data);

  const ofType = (type: string) => accounts.filter((a) => a.type === type);
  const sum = (list: AccountBalance[], sign: 1 | -1) => list.reduce((s, a) => s + sign * netBalance(a), 0);

  const assetAccounts = ofType("asset");
  const liabilityAccounts = ofType("liability");
  const equityAccounts = ofType("equity");
  const assets = sum(assetAccounts, 1);
  const liabilities = sum(liabilityAccounts, -1);
  const equity = sum(equityAccounts, -1);
  const revenue = sum(ofType("revenue"), -1);
  const expenses = sum(ofType("expense"), 1);
  const retainedEarnings = revenue - expenses;
  const totalLiabilitiesAndEquity = liabilities + equity + retainedEarnings;

  const line = (a: AccountBalance, sign: 1 | -1) => (
    <div key={a.id} className="flex justify-between">
      <span className="text-muted-foreground">{a.code} — {a.name}</span>
      <span className="text-foreground">{formatMoney(sign * netBalance(a))}</span>
    </div>
  );

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Balance Sheet</h1>
        <p className="text-muted-foreground text-xs">Snapshot as of today</p>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-red-600 text-xs">Could not load the Balance Sheet. Please try again.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg p-5 space-y-4 text-xs">
          <div className="space-y-1">
            <h2 className="font-semibold mb-1.5 text-foreground">Assets</h2>
            {assetAccounts.map((a) => line(a, 1))}
            <div className="flex justify-between font-medium border-t border-border pt-1.5 text-foreground"><span>Total Assets</span><span>{formatMoney(assets)}</span></div>
          </div>

          <div className="space-y-1">
            <h2 className="font-semibold mb-1.5 text-foreground">Liabilities</h2>
            {liabilityAccounts.map((a) => line(a, -1))}
            <div className="flex justify-between font-medium border-t border-border pt-1.5 text-foreground"><span>Total Liabilities</span><span>{formatMoney(liabilities)}</span></div>
          </div>

          <div className="space-y-1">
            <h2 className="font-semibold mb-1.5 text-foreground">Equity</h2>
            {equityAccounts.map((a) => line(a, -1))}
            <div className="flex justify-between"><span className="text-muted-foreground">Retained Earnings (profit so far)</span><span className="text-foreground">{formatMoney(retainedEarnings)}</span></div>
          </div>

          <div className="flex justify-between font-bold border-t border-border pt-3 text-foreground">
            <span>Liabilities + Equity</span>
            <span>{formatMoney(totalLiabilitiesAndEquity)}</span>
          </div>

          {Math.abs(assets - totalLiabilitiesAndEquity) > 0.5 && (
            <p className="text-[11px] text-amber-600 bg-amber-50 rounded p-2">
              Assets and Liabilities + Equity do not match. Some stock changes (for example manual stock adjustments) are not posted to the books yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
