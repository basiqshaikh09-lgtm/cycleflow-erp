import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";
import { todayIST } from "@/lib/dates";
import { parseRange } from "@/lib/tally-export";
import { isFinancialRole } from "@/lib/report-access";

// One period at a time, with the opening balance worked out in the database (get_cash_book),
// so the running balance is right however many entries came before.
export default async function CashBookPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!isFinancialRole(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the Cash Book.</p>
      </div>
    );
  }

  const params = await searchParams;
  const today = todayIST();
  const monthStart = `${today.slice(0, 7)}-01`;
  const range = parseRange(params.from ?? monthStart, params.to ?? today);
  const from = range?.from ?? monthStart;
  const to = range?.to ?? today;

  const { data, error } = await supabase.rpc("get_cash_book", { p_organization_id: org.id, p_from: from, p_to: to });
  const result = (data ?? {}) as { opening?: number; rows?: any[] };
  const opening = Number(result.opening ?? 0);

  let runningBalance = opening;
  let totalIn = 0;
  let totalOut = 0;
  const rows = (result.rows ?? []).map((l: any) => {
    const debit = Number(l.debit ?? 0);
    const credit = Number(l.credit ?? 0);
    runningBalance += debit - credit;
    totalIn += debit;
    totalOut += credit;
    return { id: String(l.id), date: String(l.date), description: l.description ?? "", debit, credit, balance: runningBalance };
  });

  const showDate = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
  const input = "border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Cash Book</h1>
        <p className="text-muted-foreground text-xs">Every cash transaction in the period, with the running balance</p>
      </div>

      <form method="get" className="bg-card border border-border rounded-lg p-3 flex flex-wrap items-end gap-2">
        <label className="text-[10px] text-muted-foreground">From<input type="date" name="from" defaultValue={from} className={`${input} block`} /></label>
        <label className="text-[10px] text-muted-foreground">To<input type="date" name="to" defaultValue={to} className={`${input} block`} /></label>
        <button type="submit" className="bg-brand text-brand-foreground rounded-md px-3 py-2 text-xs font-medium">Show</button>
        {!range && <p className="text-[10px] text-red-600 w-full">Those dates were not valid (up to about a year). Showing this month.</p>}
      </form>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-red-600 text-xs">Could not load the Cash Book. Please try again.</p>
        </div>
      ) : (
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
                <tr className="border-t border-border bg-muted/40">
                  <td className="px-3 py-1.5 text-muted-foreground">{showDate(from)}</td>
                  <td className="px-3 py-1.5 font-medium text-foreground">Opening balance</td>
                  <td className="px-3 py-1.5" />
                  <td className="px-3 py-1.5" />
                  <td className="px-3 py-1.5 text-right font-medium text-foreground">{formatMoney(opening)}</td>
                </tr>
                {rows.length === 0 ? (
                  <tr><td colSpan={5} className="p-4 text-muted-foreground text-center">No cash transactions in this period.</td></tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="px-3 py-1.5 text-muted-foreground whitespace-nowrap">{showDate(r.date)}</td>
                      <td className="px-3 py-1.5 text-foreground">{r.description}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{r.debit > 0 ? formatMoney(r.debit) : "—"}</td>
                      <td className="px-3 py-1.5 text-right text-foreground">{r.credit > 0 ? formatMoney(r.credit) : "—"}</td>
                      <td className="px-3 py-1.5 text-right font-medium text-foreground">{formatMoney(r.balance)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t border-border font-semibold bg-muted">
                  <td className="px-3 py-2 text-foreground" colSpan={2}>Closing balance ({showDate(to)})</td>
                  <td className="px-3 py-2 text-right text-foreground">{formatMoney(totalIn)}</td>
                  <td className="px-3 py-2 text-right text-foreground">{formatMoney(totalOut)}</td>
                  <td className="px-3 py-2 text-right text-foreground">{formatMoney(runningBalance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
