import { getCurrentOrg } from "@/lib/get-current-org";

export default async function CashBookPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: cashAccount } = await supabase
    .from("chart_of_accounts")
    .select("id")
    .eq("organization_id", org.id)
    .eq("code", "1000")
    .maybeSingle();

  const { data: lines } = cashAccount
    ? await supabase
        .from("journal_entry_lines")
        .select("debit, credit, journal_entries!inner(description, entry_date, created_at)")
        .eq("account_id", cashAccount.id)
        .order("journal_entries(created_at)", { ascending: true })
    : { data: [] };

  let runningBalance = 0;
  const rows = (lines ?? []).map((l: any) => {
    runningBalance += Number(l.debit) - Number(l.credit);
    return {
      date: l.journal_entries.entry_date,
      description: l.journal_entries.description,
      debit: Number(l.debit),
      credit: Number(l.credit),
      balance: runningBalance,
    };
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Cash Book</h1>
        <p className="text-slate-500 text-sm">Every cash transaction, in order.</p>
      </div>

      <div className="bg-white rounded-2xl border">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-3 whitespace-nowrap">Date</th>
                <th className="p-3 whitespace-nowrap">Description</th>
                <th className="p-3 text-right whitespace-nowrap">Debit (In)</th>
                <th className="p-3 text-right whitespace-nowrap">Credit (Out)</th>
                <th className="p-3 text-right whitespace-nowrap">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-slate-500 text-center">No cash transactions yet.</td></tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3 whitespace-nowrap">{new Date(r.date).toLocaleDateString()}</td>
                    <td className="p-3 whitespace-nowrap">{r.description}</td>
                    <td className="p-3 text-right whitespace-nowrap">{r.debit > 0 ? `₹${r.debit.toFixed(2)}` : "—"}</td>
                    <td className="p-3 text-right whitespace-nowrap">{r.credit > 0 ? `₹${r.credit.toFixed(2)}` : "—"}</td>
                    <td className="p-3 text-right whitespace-nowrap font-medium">₹{r.balance.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}