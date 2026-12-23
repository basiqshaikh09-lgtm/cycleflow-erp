import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";
import { isFinancialRole } from "@/lib/report-access";
import ReconciliationTable from "./reconciliation-table";

// The database (get_bank_reconciliation) returns every line not yet ticked plus the latest
// 200 ticked ones, and works out the unticked total itself, so nothing is cut off at 1000.
export default async function BankReconciliationPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!isFinancialRole(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can use Bank Reconciliation.</p>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("get_bank_reconciliation", { p_organization_id: org.id });
  const result = (data ?? {}) as { unreconciled_total?: number; unreconciled_count?: number; rows?: any[] };

  const rows = (result.rows ?? []).map((l: any) => ({
    id: String(l.id),
    date: String(l.date),
    description: l.description ?? "",
    debit: Number(l.debit ?? 0),
    credit: Number(l.credit ?? 0),
    reconciled: l.reconciled === true,
  }));

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Bank Reconciliation</h1>
        <p className="text-muted-foreground text-xs">Check off each transaction as it appears on your bank statement. UPI, card and bank-transfer payments are listed here; cash stays in the Cash Book.</p>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-red-600 text-xs">Could not load Bank Reconciliation. Please try again.</p>
        </div>
      ) : (
        <>
          <div className="bg-amber-50 text-amber-700 rounded-lg p-3 text-xs">
            Not yet ticked: {Number(result.unreconciled_count ?? 0)} entries, {formatMoney(Number(result.unreconciled_total ?? 0))}
            <span className="block text-[10px] mt-0.5">Shows every entry not yet ticked and the latest 200 ticked ones. Reload the page to update this total after ticking.</span>
          </div>
          <ReconciliationTable rows={rows} />
        </>
      )}
    </div>
  );
}
