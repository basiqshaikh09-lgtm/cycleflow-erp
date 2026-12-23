import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";
import { isFinancialRole, netBalance, toAccountBalances } from "@/lib/report-access";

// All-time balances, added up inside the database (get_account_balances), so there is
// no 1000-row limit however many entries the shop has.
export default async function TrialBalancePage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!isFinancialRole(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the Trial Balance.</p>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("get_account_balances", { p_organization_id: org.id });
  const accounts = toAccountBalances(data);

  let totalDebit = 0;
  let totalCredit = 0;
  const rows = accounts.map((acc) => {
    const net = netBalance(acc);
    if (net > 0) totalDebit += net;
    if (net < 0) totalCredit += -net;
    return { ...acc, net };
  });

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Trial Balance</h1>
        <p className="text-muted-foreground text-xs">All-time closing balance of every account</p>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-red-600 text-xs">Could not load the Trial Balance. Please try again.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">Account</th>
                  <th className="px-3 py-2 text-foreground font-medium">Type</th>
                  <th className="px-3 py-2 text-right text-foreground font-medium">Debit</th>
                  <th className="px-3 py-2 text-right text-foreground font-medium">Credit</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={4} className="p-4 text-muted-foreground text-center">No accounting activity yet.</td></tr>
                ) : (
                  rows.map((acc) => (
                    <tr key={acc.id} className="border-t border-border">
                      <td className="px-3 py-1.5 text-foreground">{acc.code} — {acc.name}</td>
                      <td className="px-3 py-1.5 capitalize text-muted-foreground">{acc.type}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{acc.net > 0 ? formatMoney(acc.net) : "—"}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{acc.net < 0 ? formatMoney(-acc.net) : "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-border font-semibold bg-muted">
                    <td className="px-3 py-2 text-foreground" colSpan={2}>Total</td>
                    <td className="px-3 py-2 text-right text-foreground">{formatMoney(totalDebit)}</td>
                    <td className="px-3 py-2 text-right text-foreground">{formatMoney(totalCredit)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {rows.length > 0 && Math.abs(totalDebit - totalCredit) > 0.5 && (
            <p className="text-[11px] text-red-600 p-3 border-t border-border">
              Debit and credit totals do not match. Please tell support; the books need checking.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
