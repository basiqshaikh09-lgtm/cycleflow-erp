import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { buildTally, parseRange, tallyPresets } from "@/lib/tally-export";
import { loadTallyData } from "@/lib/tally-data";

const FINANCIAL_ROLES = ["owner", "admin", "manager", "accountant"];

const ROWS: { key: "sales" | "returns" | "receipts" | "writeoffs" | "purchases" | "debitnotes" | "payments" | "expenses"; label: string }[] = [
  { key: "sales", label: "Sales bills" },
  { key: "returns", label: "Sales returns (credit notes)" },
  { key: "receipts", label: "Money received later from customers" },
  { key: "writeoffs", label: "Balances written off" },
  { key: "purchases", label: "Purchase bills" },
  { key: "debitnotes", label: "Returns to suppliers (debit notes)" },
  { key: "payments", label: "Payments made to suppliers" },
  { key: "expenses", label: "Expenses" },
];

export default async function TallyExportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Reports") || typeof role !== "string" || !FINANCIAL_ROLES.includes(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can export to Tally.</p>
      </div>
    );
  }

  const params = await searchParams;
  const today = todayIST();
  const presets = tallyPresets(today);
  const range = parseRange(params.from, params.to) ?? presets.thisMonth;
  const rangeWasBad = Boolean(params.from || params.to) && !parseRange(params.from, params.to);

  let built: ReturnType<typeof buildTally> | null = null;
  let loadError: string | null = null;
  try {
    built = buildTally(await loadTallyData(supabase, org.id, range.from, range.to));
  } catch (err) {
    console.error("Tally preview failed:", err);
    loadError = "Could not load this period. Please try again.";
  }

  const query = `from=${range.from}&to=${range.to}`;
  const linkClass = "border border-border rounded-md px-2.5 py-1.5 text-xs font-medium text-foreground";
  const hasVouchers = Boolean(built && built.vouchers.length > 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Export to Tally</h1>
        <p className="text-muted-foreground text-xs">Choose a period, download two files, import them into Tally Prime or Tally ERP 9.</p>
      </div>

      <form method="get" className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted-foreground space-y-1 block">
            <span>From</span>
            <input type="date" name="from" defaultValue={range.from} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
          <label className="text-xs text-muted-foreground space-y-1 block">
            <span>To</span>
            <input type="date" name="to" defaultValue={range.to} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="submit" className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium">Show</button>
          <Link prefetch={false} href={`/reports/tally-export?from=${presets.thisMonth.from}&to=${presets.thisMonth.to}`} className={linkClass}>This month</Link>
          <Link prefetch={false} href={`/reports/tally-export?from=${presets.lastMonth.from}&to=${presets.lastMonth.to}`} className={linkClass}>Last month</Link>
          <Link prefetch={false} href={`/reports/tally-export?from=${presets.thisFinancialYear.from}&to=${presets.thisFinancialYear.to}`} className={linkClass}>This financial year</Link>
        </div>
        {rangeWasBad && (
          <p className="text-xs text-red-600">Those dates were not valid (the period can be up to about a year). Showing this month instead.</p>
        )}
      </form>

      {loadError && (
        <div className="bg-card border border-border rounded-lg p-4"><p className="text-xs text-red-600">{loadError}</p></div>
      )}

      {built && (
        <>
          <div className="bg-card border border-border rounded-lg p-4 space-y-2">
            <p className="text-xs font-medium text-foreground">What will be exported ({range.from} to {range.to})</p>
            <table className="w-full text-xs">
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.key} className="border-t border-border first:border-t-0">
                    <td className="py-1.5 text-muted-foreground">{r.label}</td>
                    <td className="py-1.5 text-right text-foreground">{built!.summary[r.key].count}</td>
                    <td className="py-1.5 text-right text-foreground w-28">{formatMoney(built!.summary[r.key].amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-border">
                  <td className="py-1.5 text-muted-foreground">Ledgers (customers, suppliers, sales and tax accounts)</td>
                  <td className="py-1.5 text-right text-foreground">{built.summary.ledgers}</td>
                  <td className="w-28" />
                </tr>
              </tbody>
            </table>
          </div>

          {built.warnings.length > 0 && (
            <div className="bg-card border border-red-300 rounded-lg p-4 space-y-1">
              <p className="text-xs font-medium text-red-600">{built.warnings.length} item(s) were left out because they do not add up. Fix them in CycleFlow, then export again:</p>
              <ul className="text-xs text-red-600 list-disc pl-4 space-y-0.5">
                {built.warnings.slice(0, 20).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
              {built.warnings.length > 20 && <p className="text-xs text-red-600">…and {built.warnings.length - 20} more.</p>}
            </div>
          )}

          <div className="bg-card border border-border rounded-lg p-4 space-y-2">
            <p className="text-xs font-medium text-foreground">Download</p>
            {hasVouchers ? (
              <>
              <div className="flex flex-col sm:flex-row gap-2">
                <a href={`/api/reports/tally?part=ledgers&${query}`} download className="bg-primary text-primary-foreground rounded-md px-3 py-2 text-xs font-medium text-center">1. Ledgers (import first)</a>
                <a href={`/api/reports/tally?part=vouchers&${query}`} download className="bg-primary text-primary-foreground rounded-md px-3 py-2 text-xs font-medium text-center">2. Vouchers</a>
                <a href={`/api/reports/tally?part=excel&${query}`} download className="border border-border rounded-md px-3 py-2 text-xs font-medium text-center text-foreground">Readable Excel (to check)</a>
              </div>
              <p className="text-[11px] text-muted-foreground">The two XML files are for Tally only and look jumbled if opened. To see what is in them, download the readable Excel.</p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Nothing to export in this period.</p>
            )}
          </div>
        </>
      )}

      <div className="bg-card border border-border rounded-lg p-4 space-y-2">
        <p className="text-xs font-medium text-foreground">How to import</p>
        <ol className="text-xs text-muted-foreground list-decimal pl-4 space-y-1">
          <li>Open your company in Tally.</li>
          <li>Gateway of Tally &rarr; Import Data &rarr; <b>Masters</b>. Pick the Ledgers file. Choose <b>Ignore Duplicates</b>.</li>
          <li>Gateway of Tally &rarr; Import Data &rarr; <b>Vouchers</b>. Pick the Vouchers file.</li>
          <li>If several months are exported one by one, import them in date order. Never import the same period twice, because Tally will create the vouchers again.</li>
          <li>If Tally shows errors, open the Tally.imp file in the Tally folder. It lists every voucher it refused and why.</li>
        </ol>
        <p className="text-xs text-muted-foreground">
          Not included: stock items and closing stock, customer GSTIN and state, and HSN codes. Tally gets the money entries only (sales, purchases, tax, receipts, payments, expenses), so use it for your books and let your CA check GST returns against the GST report.
        </p>
      </div>
    </div>
  );
}
