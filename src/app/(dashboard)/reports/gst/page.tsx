import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const FINANCIAL_ROLES = ["owner", "admin", "manager", "accountant"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Bucket = { count: number; taxable: number; tax: number };
type Row = { id: string; number: string; date: string; inter: boolean; taxable: number; tax: number; total?: number; gstin: string | null; customer?: string | null; supplier?: string | null; invoice_number?: string };
type GstReport = {
  sales: { intra: Bucket; inter: Bucket; b2c: Bucket; b2b: Row[] };
  returns: { intra: Bucket; inter: Bucket; list: Row[] };
  hsn: { hsn: string; qty: number; taxable: number }[];
  purchases: { intra_tax: number; inter_tax: number; list: Row[] };
  purchase_returns?: { intra_tax: number; inter_tax: number; list: (Row & { purchase_number?: string; supplier_bill?: string | null })[] };
};

const num = (v: unknown) => Number(v ?? 0);
// CGST and SGST are each exactly half of same-state GST; shown with paise so the two halves add up exactly
const half = (v: number) => {
  const h = Math.round(num(v) * 100) / 200;
  return `${h < 0 ? "-" : ""}₹${Math.abs(h).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const pad = (n: number) => String(n).padStart(2, "0");

export default async function GSTReportPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Reports") || typeof role !== "string" || !FINANCIAL_ROLES.includes(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the GST report.</p>
      </div>
    );
  }

  const params = await searchParams;
  const [todayYear, todayMonth] = todayIST().split("-").map(Number);
  const monthIn = Number(params.month);
  const yearIn = Number(params.year);
  const month = Number.isInteger(monthIn) && monthIn >= 1 && monthIn <= 12 ? monthIn : todayMonth;
  const year = Number.isInteger(yearIn) && yearIn >= 2000 && yearIn <= 2100 ? yearIn : todayYear;

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const from = `${year}-${pad(month)}-01`;
  const to = `${year}-${pad(month)}-${pad(lastDay)}`;

  const { data, error } = await supabase.rpc("get_gst_report", { p_organization_id: org.id, p_from: from, p_to: to });
  if (error) console.error("GST report failed:", error.message);
  const { data: lock } = await supabase.from("period_locks").select("locked_through").eq("organization_id", org.id).maybeSingle();
  const isLocked = !!lock && lock.locked_through >= to;
  const isFinished = to < todayIST();
  const r = (data ?? null) as GstReport | null;

  const zero: Bucket = { count: 0, taxable: 0, tax: 0 };
  const salesIntra = r?.sales?.intra ?? zero;
  const salesInter = r?.sales?.inter ?? zero;
  const b2c = r?.sales?.b2c ?? zero;
  const b2b = r?.sales?.b2b ?? [];
  const retIntra = r?.returns?.intra ?? zero;
  const retInter = r?.returns?.inter ?? zero;
  const retList = r?.returns?.list ?? [];
  const hsn = r?.hsn ?? [];
  const purchases = r?.purchases?.list ?? [];
  const purIntraTax = num(r?.purchases?.intra_tax);
  const purInterTax = num(r?.purchases?.inter_tax);
  const purRetList = r?.purchase_returns?.list ?? [];
  const purRetIntraTax = num(r?.purchase_returns?.intra_tax);
  const purRetInterTax = num(r?.purchase_returns?.inter_tax);

  const netIntraTax = num(salesIntra.tax) - num(retIntra.tax);
  const netInterTax = num(salesInter.tax) - num(retInter.tax);
  const netIntraTaxable = num(salesIntra.taxable) - num(retIntra.taxable);
  const netInterTaxable = num(salesInter.taxable) - num(retInter.taxable);

  const card = "bg-card border border-border rounded-lg p-4";
  const th = "p-2 text-foreground";

  return (
    <div className="max-w-4xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">GST Summary</h1>
        <p className="text-muted-foreground text-xs">
          Reference summary for {MONTHS[month - 1]} {year}. Sales returns (credit notes) are subtracted. Use it alongside your CA for actual GSTR filing.
        </p>
        {isLocked ? (
          <p className="text-xs text-green-600 mt-1">Locked: these figures can no longer change.</p>
        ) : isFinished ? (
          <p className="text-xs text-amber-600 mt-1">Not locked. After you file this month, <Link prefetch={false} href="/reports/month-lock" className="underline">lock it</Link> so nothing changes.</p>
        ) : null}
      </div>

      <form className="flex flex-wrap gap-2">
        <select name="month" defaultValue={month} className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select name="year" defaultValue={year} className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
          {[todayYear - 2, todayYear - 1, todayYear, todayYear + 1].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <button type="submit" className="border border-border rounded-md px-3 py-2 text-xs font-medium text-foreground">View</button>
      </form>

      {error && (
        <div className={card}><p className="text-xs text-red-600">Could not load the GST report. Please try again.</p></div>
      )}

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">Tax on sales, after returns</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="border border-border rounded-md p-3 space-y-0.5">
            <p className="text-muted-foreground mb-1">Same state (CGST + SGST)</p>
            <p className="text-foreground">Sales taxable: {formatMoney(salesIntra.taxable)} &middot; tax {formatMoney(salesIntra.tax)}</p>
            <p className="text-foreground">Returns taxable: {formatMoney(retIntra.taxable)} &middot; tax {formatMoney(retIntra.tax)}</p>
            <p className="font-semibold text-foreground pt-1">Net taxable {formatMoney(netIntraTaxable)} &middot; Net tax {formatMoney(netIntraTax)}</p>
            <p className="font-semibold text-foreground">CGST {half(netIntraTax)} &middot; SGST {half(netIntraTax)}</p>
          </div>
          <div className="border border-border rounded-md p-3 space-y-0.5">
            <p className="text-muted-foreground mb-1">Other state (IGST)</p>
            <p className="text-foreground">Sales taxable: {formatMoney(salesInter.taxable)} &middot; tax {formatMoney(salesInter.tax)}</p>
            <p className="text-foreground">Returns taxable: {formatMoney(retInter.taxable)} &middot; tax {formatMoney(retInter.tax)}</p>
            <p className="font-semibold text-foreground pt-1">Net taxable {formatMoney(netInterTaxable)} &middot; Net tax {formatMoney(netInterTax)}</p>
          </div>
        </div>
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">GSTR-1: Sales</h2>
        <p className="text-xs font-medium mb-1.5 text-foreground">B2B invoices (customer has GSTIN)</p>
        {b2b.length === 0 ? (
          <p className="text-muted-foreground text-xs mb-3">No B2B invoices this month.</p>
        ) : (
          <div className="overflow-x-auto mb-3">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Invoice #</th><th className={th}>Customer</th><th className={th}>GSTIN</th><th className={th}>Type</th>
                  <th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>Tax</th>
                </tr>
              </thead>
              <tbody>
                {b2b.map((inv) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.number}</td>
                    <td className="p-2 text-muted-foreground">{inv.customer}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.gstin}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.inter ? "IGST" : "CGST+SGST"}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(inv.taxable)}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(inv.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs font-medium mb-1.5 text-foreground">B2C total (no GSTIN) &mdash; {b2c.count} invoice(s)</p>
        <div className="text-xs flex justify-between border-t border-border pt-1.5"><span className="text-muted-foreground">Taxable value</span><span className="text-foreground">{formatMoney(b2c.taxable)}</span></div>
        <div className="text-xs flex justify-between"><span className="text-muted-foreground">Tax</span><span className="text-foreground">{formatMoney(b2c.tax)}</span></div>
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">Sales returns (credit notes)</h2>
        {retList.length === 0 ? (
          <p className="text-muted-foreground text-xs">No returns this month.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Credit note</th><th className={th}>Against invoice</th><th className={th}>Customer</th><th className={th}>GSTIN</th>
                  <th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>Tax</th>
                </tr>
              </thead>
              <tbody>
                {retList.map((cn) => (
                  <tr key={cn.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{cn.number}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{cn.invoice_number}</td>
                    <td className="p-2 text-muted-foreground">{cn.customer ?? "Walk-in"}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{cn.gstin ?? "—"}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(cn.taxable)}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(cn.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">HSN-wise summary (sales, before returns)</h2>
        {hsn.length === 0 ? (
          <p className="text-muted-foreground text-xs">No sales this month.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr><th className={th}>HSN code</th><th className={th}>Quantity</th><th className={`${th} text-right`}>Taxable value</th></tr>
            </thead>
            <tbody>
              {hsn.map((h) => (
                <tr key={h.hsn} className="border-t border-border">
                  <td className="p-2 text-muted-foreground">{h.hsn}</td>
                  <td className="p-2 text-muted-foreground">{num(h.qty)}</td>
                  <td className="p-2 text-right text-foreground">{formatMoney(h.taxable)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">Purchases (tax you paid, available as input credit)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-3">
          <div className="border border-border rounded-md p-3"><p className="text-muted-foreground mb-1">Same state (CGST + SGST)</p><p className="text-foreground">{formatMoney(purIntraTax)}</p><p className="text-foreground">CGST {half(purIntraTax)} &middot; SGST {half(purIntraTax)}</p></div>
          <div className="border border-border rounded-md p-3"><p className="text-muted-foreground mb-1">Other state (IGST)</p><p className="text-foreground">{formatMoney(purInterTax)}</p></div>
        </div>
        {purchases.length === 0 ? (
          <p className="text-muted-foreground text-xs">No purchases this month.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Bill #</th><th className={th}>Supplier</th><th className={th}>GSTIN</th><th className={th}>Type</th>
                  <th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>Tax</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((inv) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.number}</td>
                    <td className="p-2 text-muted-foreground">{inv.supplier}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.gstin ?? "—"}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{inv.inter ? "IGST" : "CGST+SGST"}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(inv.taxable)}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(inv.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold mb-2 text-foreground">Purchase returns (debit notes: input credit given back)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-3">
          <div className="border border-border rounded-md p-3 space-y-0.5">
            <p className="text-muted-foreground mb-1">Same state (CGST + SGST)</p>
            <p className="text-foreground">Given back {formatMoney(purRetIntraTax)}</p>
            <p className="font-semibold text-foreground">Net input credit {formatMoney(purIntraTax - purRetIntraTax)}</p>
            <p className="text-foreground">CGST {half(purIntraTax - purRetIntraTax)} &middot; SGST {half(purIntraTax - purRetIntraTax)}</p>
          </div>
          <div className="border border-border rounded-md p-3 space-y-0.5">
            <p className="text-muted-foreground mb-1">Other state (IGST)</p>
            <p className="text-foreground">Given back {formatMoney(purRetInterTax)}</p>
            <p className="font-semibold text-foreground">Net input credit {formatMoney(purInterTax - purRetInterTax)}</p>
          </div>
        </div>
        {purRetList.length === 0 ? (
          <p className="text-muted-foreground text-xs">No returns to suppliers this month.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className={th}>Debit note</th><th className={th}>Against bill</th><th className={th}>Supplier</th><th className={th}>GSTIN</th><th className={th}>Type</th>
                  <th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>Tax</th>
                </tr>
              </thead>
              <tbody>
                {purRetList.map((d) => (
                  <tr key={d.id} className="border-t border-border">
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{d.number}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{d.supplier_bill ?? d.purchase_number ?? "—"}</td>
                    <td className="p-2 text-muted-foreground">{d.supplier ?? "—"}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{d.gstin ?? "—"}</td>
                    <td className="p-2 text-muted-foreground whitespace-nowrap">{d.inter ? "IGST" : "CGST+SGST"}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(d.taxable)}</td>
                    <td className="p-2 text-right text-foreground">{formatMoney(d.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        This is a reference summary from your own records. It is not a submission to the GST portal. Whether a bill is same-state or other-state depends on the state names saved for the shop and the customer or supplier. Your CA should check it before filing.
      </p>
    </div>
  );
}
