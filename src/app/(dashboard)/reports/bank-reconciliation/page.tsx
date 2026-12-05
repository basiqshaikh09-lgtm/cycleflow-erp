import { getCurrentOrg } from "@/lib/get-current-org";
import ReconciliationTable from "./reconciliation-table";

export default async function BankReconciliationPage() {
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
        .select("id, debit, credit, reconciled, journal_entries!inner(description, entry_date, created_at)")
        .eq("account_id", cashAccount.id)
        .order("journal_entries(created_at)", { ascending: false })
    : { data: [] };

  const rows = (lines ?? []).map((l: any) => ({
    id: l.id,
    date: l.journal_entries.entry_date,
    description: l.journal_entries.description,
    debit: Number(l.debit),
    credit: Number(l.credit),
    reconciled: l.reconciled,
  }));

  const unreconciledTotal = rows.filter((r) => !r.reconciled).reduce((sum, r) => sum + r.debit - r.credit, 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Bank Reconciliation</h1>
        <p className="text-muted-foreground text-xs">Check off each transaction as it appears on your bank statement</p>
      </div>

      <div className="bg-amber-50 text-amber-700 rounded-lg p-3 text-xs">
        Unreconciled amount: ₹{unreconciledTotal.toFixed(0)}
      </div>

      <ReconciliationTable rows={rows} />
    </div>
  );
}