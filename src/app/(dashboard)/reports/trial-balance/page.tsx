import { getCurrentOrg } from "@/lib/get-current-org";

export default async function TrialBalancePage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: accounts } = await supabase
    .from("chart_of_accounts")
    .select("*")
    .eq("organization_id", org.id)
    .order("code");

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
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Trial Balance</h1>
        <p className="text-slate-500">All-time account balances.</p>
      </div>

      <div className="bg-white rounded-2xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left">
            <tr>
              <th className="p-3">Account</th>
              <th className="p-3">Type</th>
              <th className="p-3 text-right">Debit</th>
              <th className="p-3 text-right">Credit</th>
            </tr>
          </thead>
          <tbody>
            {!accounts || accounts.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-slate-500 text-center">
                  No accounting activity yet.
                </td>
              </tr>
            ) : (
              accounts.map((acc) => {
                const t = totals[acc.id] ?? { debit: 0, credit: 0 };
                totalDebit += t.debit;
                totalCredit += t.credit;
                return (
                  <tr key={acc.id} className="border-t">
                    <td className="p-3">
                      {acc.code} — {acc.name}
                    </td>
                    <td className="p-3 capitalize text-slate-500">{acc.type}</td>
                    <td className="p-3 text-right">
                      {t.debit > 0 ? `₹${t.debit.toFixed(2)}` : "—"}
                    </td>
                    <td className="p-3 text-right">
                      {t.credit > 0 ? `₹${t.credit.toFixed(2)}` : "—"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {accounts && accounts.length > 0 && (
            <tfoot>
              <tr className="border-t font-semibold bg-slate-50">
                <td className="p-3" colSpan={2}>
                  Total
                </td>
                <td className="p-3 text-right">₹{totalDebit.toFixed(2)}</td>
                <td className="p-3 text-right">₹{totalCredit.toFixed(2)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}