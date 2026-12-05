import { getCurrentOrg } from "@/lib/get-current-org";

export default async function TrialBalancePage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: accounts } = await supabase.from("chart_of_accounts").select("*").eq("organization_id", org.id).order("code");
  const { data: lines } = await supabase
    .from("journal_entry_lines")
    .select("account_id, debit, credit, journal_entries!inner(organization_id)")
    .eq("journal_entries.organization_id", org.id);

  const totals: Record<string, { debit: number; credit: number }> = {};
  for (const line of lines ?? []) {
    if (!totals[line.account_id]) totals[line.account_id] = { debit: 0, credit: 0 };
    totals[line.account_id].debit += Number(line.debit);
    totals[line.account_id].credit += Number(line.credit);
  }

  let totalDebit = 0;
  let totalCredit = 0;

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Trial Balance</h1>
        <p className="text-muted-foreground text-xs">All-time account balances</p>
      </div>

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
              {!accounts || accounts.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-muted-foreground text-center">No accounting activity yet.</td></tr>
              ) : (
                accounts.map((acc) => {
                  const t = totals[acc.id] ?? { debit: 0, credit: 0 };
                  totalDebit += t.debit;
                  totalCredit += t.credit;
                  return (
                    <tr key={acc.id} className="border-t border-border">
                      <td className="px-3 py-1.5 text-foreground">{acc.code} — {acc.name}</td>
                      <td className="px-3 py-1.5 capitalize text-muted-foreground">{acc.type}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{t.debit > 0 ? `₹${t.debit.toFixed(0)}` : "—"}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{t.credit > 0 ? `₹${t.credit.toFixed(0)}` : "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {accounts && accounts.length > 0 && (
              <tfoot>
                <tr className="border-t border-border font-semibold bg-muted">
                  <td className="px-3 py-2 text-foreground" colSpan={2}>Total</td>
                  <td className="px-3 py-2 text-right text-foreground">₹{totalDebit.toFixed(0)}</td>
                  <td className="px-3 py-2 text-right text-foreground">₹{totalCredit.toFixed(0)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}