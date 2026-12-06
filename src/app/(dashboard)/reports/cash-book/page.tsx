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
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Cash Book</h1>
        <p className="text-muted-foreground text-xs">Every cash transaction, in order</p>
      </div>

      <div className="bg-card border border-border rounded-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2 text-foreground font-medium">Date</th>
                <th className="px-3 py-2 text-foreground font-medium">Description</th>
                <th className="px-3 py-2 text-right text-foreground font-medium">In</th>
                <th className="px-3 py-2 text-right text-foreground font-medium">Out</th>
                <th className="px-3 py-2 text-right text-foreground font-medium">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-muted-foreground text-center">No cash transactions yet.</td></tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="px-3 py-1.5 text-muted-foreground">{new Date(r.date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                    <td className="px-3 py-1.5 text-foreground">{r.description}</td>
                    <td className="px-3 py-1.5 text-right text-foreground">{r.debit > 0 ? `₹${r.debit.toFixed(0)}` : "—"}</td>
                    <td className="px-3 py-1.5 text-right text-foreground">{r.credit > 0 ? `₹${r.credit.toFixed(0)}` : "—"}</td>
                    <td className="px-3 py-1.5 text-right font-medium text-foreground">₹{r.balance.toFixed(0)}</td>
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