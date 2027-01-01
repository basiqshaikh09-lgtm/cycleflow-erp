import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatMoney } from "@/lib/money";
import { addDays, todayIST } from "@/lib/dates";
import { isFinancialRole } from "@/lib/report-access";
import { PERIODS, periodEnd, periodName, toDay, toPeriod, toRevenueRows, type Period } from "@/lib/revenue";

const NAMES: Record<Period, string> = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };

const less = (returns: number, letOff: number) => `${returns > 0 ? `, less returns ${formatMoney(returns)}` : ""}${letOff > 0 ? `, less balance written off ${formatMoney(letOff)}` : ""}`;

// The whole revenue history, with GST, as on the bills. The dashboard shows only this week.
export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ by?: string; from?: string; to?: string }> }) {
  const { supabase, org, role } = await getCurrentOrg();
  if (!isFinancialRole(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the revenue.</p></div>;
  }

  const params = await searchParams;
  const by = toPeriod(params.by);
  const today = todayIST();
  let from = toDay(params.from);
  let to = toDay(params.to);
  if (from && to && from > to) [from, to] = [to, from];
  const lastDays = by === "day" && !from && !to; // daily without dates: the last 60 days, not hundreds of lines
  if (lastDays) from = addDays(today, -59);

  const { data, error } = await supabase.rpc("get_revenue", { p_organization_id: org.id, p_by: by, p_from: from, p_to: to });
  const rows = toRevenueRows(data);
  const sum = (k: "bills" | "sales" | "returns" | "letOff" | "revenue") => rows.reduce((s, r) => s + r[k], 0);
  const most = Math.max(...rows.map((r) => r.revenue), 1);

  const link = (p: Period) => {
    const sp = new URLSearchParams({ by: p });
    if (toDay(params.from)) sp.set("from", params.from!);
    if (toDay(params.to)) sp.set("to", params.to!);
    return `/reports/revenue?${sp.toString()}`;
  };
  // only the days of a line that are inside the chosen dates
  const inside = (start: string) => {
    const end = periodEnd(by, start);
    return `from=${from && from > start ? from : start}&to=${to && to < end ? to : end}`;
  };
  const input = "border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-3xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Revenue</h1>
        <p className="text-muted-foreground text-xs">With GST, as on your bills, less returns and discounts</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-3 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <Link key={p} prefetch={false} href={link(p)} aria-current={p === by ? "page" : undefined} className={`rounded-md border px-3 py-1.5 text-xs font-medium ${p === by ? "border-brand bg-brand text-brand-foreground" : "border-border text-foreground"}`}>{NAMES[p]}</Link>
          ))}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="by" value={by} />
          <label className="text-[10px] text-muted-foreground">From<input type="date" name="from" defaultValue={from ?? ""} className={`${input} block`} /></label>
          <label className="text-[10px] text-muted-foreground">To<input type="date" name="to" defaultValue={to ?? ""} className={`${input} block`} /></label>
          <button type="submit" className="bg-brand text-brand-foreground rounded-md px-3 py-2 text-xs font-medium">Show</button>
          {(toDay(params.from) || toDay(params.to)) && <Link prefetch={false} href={`/reports/revenue?by=${by}`} className="px-2 py-2 text-xs text-brand">Clear dates</Link>}
        </form>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load the revenue. Run the database file 2027-01-01-revenue.sql, then reload.</p></div>
      ) : (
        <div className="bg-card border border-border rounded-lg">
          <div className="p-3 border-b border-border">
            <p className="text-[11px] text-muted-foreground">{lastDays ? "Revenue of the last 60 days" : from || to ? "Revenue of the chosen dates" : "Revenue since your first bill"}</p>
            <p className="text-xl font-bold text-foreground">{formatMoney(sum("revenue"))}</p>
            <p className="text-[11px] text-muted-foreground">{sum("bills")} bills, {formatMoney(sum("sales"))}{less(sum("returns"), sum("letOff"))}</p>
          </div>
          {rows.length === 0 ? (
            <p className="p-4 text-muted-foreground text-xs">No bills in this time.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.start}>
                  <Link prefetch={false} href={by === "day" ? `/sales?${inside(r.start)}` : `/reports/revenue?by=${by === "year" ? "month" : "day"}&${inside(r.start)}`} className="block p-3 hover:bg-muted/50">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-xs font-medium text-foreground">{periodName(by, r.start)}{r.start <= today && periodEnd(by, r.start) >= today && <span className="ml-1.5 font-normal text-muted-foreground">(now)</span>}</span>
                      <span className="text-sm font-semibold text-foreground whitespace-nowrap">{formatMoney(r.revenue)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max((r.revenue / most) * 100, 0)}%` }} /></div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{r.bills} {r.bills === 1 ? "bill" : "bills"}{r.returns > 0 || r.letOff > 0 ? `, ${formatMoney(r.sales)}${less(r.returns, r.letOff)}` : ""}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">A week runs from Monday to Sunday, a year from April to March. Discounts are already taken off. A return counts on the day it came back, a balance written off as discount on the day you wrote it off. Repairs are not included. GST is not your income: for profit, see <Link prefetch={false} href="/reports/profit-loss" className="text-brand">Profit &amp; Loss</Link>.</p>
    </div>
  );
}
