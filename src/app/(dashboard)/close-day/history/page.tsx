import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { isFinancialRole } from "@/lib/report-access";
import { fetchAll } from "@/lib/fetch-all";
import { todayIST } from "@/lib/dates";
import { NOTES, VERDICT_COLOR, formatCash, moveKind, verdict } from "@/lib/cash-count";
import Breakdown from "../breakdown";
import ReasonBox from "../reason-box";

interface Count {
  id: string; counted_at: string; counted_name: string | null; notes: Record<string, number> | null; coins: number; counted: number;
  opening: number | null; expected: number | null; difference: number | null; parts: unknown; late: number; replaced_by: string | null; reason: string | null;
}
interface Move { id: string; kind: string; amount: number; note: string | null; created_name: string | null; created_at: string; cancelled_at: string | null }

const when = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function CashCountHistoryPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { supabase, org, role } = await getCurrentOrg();
  if (!isFinancialRole(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see past counts.</p></div>;
  }
  const asked = (await searchParams).month ?? "";
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) ? asked : todayIST().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const from = `${month}-01T00:00:00+05:30`;
  const to = `${next}-01T00:00:00+05:30`;

  let counts: Count[] = [];
  let moves: Move[] = [];
  let failed = false;
  try {
    [counts, moves] = await Promise.all([
      fetchAll<Count>((f, t) => supabase.from("cash_counts")
        .select("id, counted_at, counted_name, notes, coins, counted, opening, expected, difference, parts, late, replaced_by, reason")
        .eq("organization_id", org.id).gte("counted_at", from).lt("counted_at", to).order("counted_at", { ascending: false }).order("id").range(f, t)),
      fetchAll<Move>((f, t) => supabase.from("cash_moves")
        .select("id, kind, amount, note, created_name, created_at, cancelled_at")
        .eq("organization_id", org.id).gte("created_at", from).lt("created_at", to).order("created_at", { ascending: false }).order("id").range(f, t)),
    ]);
  } catch {
    failed = true;
  }

  const final = counts.filter((c) => !c.replaced_by);
  const short = final.reduce((s, c) => (verdict(c.difference).kind === "short" ? s - Number(c.difference) : s), 0);
  const extra = final.reduce((s, c) => (verdict(c.difference).kind === "extra" ? s + Number(c.difference) : s), 0);
  // earlier tries of a count, oldest first
  const tries = (id: string): Count[] => {
    const before = counts.find((c) => c.replaced_by === id);
    return before ? [...tries(before.id), before] : [];
  };

  return (
    <div className="max-w-2xl space-y-3 pb-16">
      <div>
        <Link prefetch={false} href="/close-day" className="text-xs text-brand">← Back to Close the Day</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Past Cash Counts</h1>
        <p className="text-muted-foreground text-xs">Every count, who made it, and whether the cash was right. A shortage is only shown here. It does not change your accounts.</p>
      </div>

      <form method="get" className="bg-card border border-border rounded-lg p-3 flex items-end gap-2">
        <label className="text-[10px] text-muted-foreground">Month<input type="month" name="month" defaultValue={month} className="border border-border bg-background text-foreground rounded-md p-2 text-xs block" /></label>
        <button type="submit" className="bg-brand text-brand-foreground rounded-md px-3 py-2 text-xs font-medium">Show</button>
      </form>

      {failed ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load the counts. Please try again.</p></div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[["Counts", String(final.length), "text-foreground"], ["Short in total", formatCash(short), short > 0 ? "text-red-600" : "text-foreground"], ["Extra in total", formatCash(extra), extra > 0 ? "text-amber-600" : "text-foreground"]].map(([label, value, color]) => (
              <div key={label} className="bg-card border border-border rounded-lg p-3">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className={`text-base font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          <div className="bg-card border border-border rounded-lg divide-y divide-border">
            {final.length === 0 ? (
              <p className="p-6 text-xs text-muted-foreground">No counts in this month.</p>
            ) : final.map((c) => {
              const v = verdict(c.difference);
              const earlier = tries(c.id);
              const notes = NOTES.filter((n) => Number(c.notes?.[n] ?? 0) > 0).map((n) => `₹${n} × ${c.notes![n]}`);
              if (Number(c.coins) > 0) notes.push(`coins and other ${formatCash(c.coins)}`);
              return (
                <div key={c.id} className="p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-foreground">{when(c.counted_at)}</p>
                      <p className="text-[11px] text-muted-foreground">{c.counted_name ?? "Unknown"} counted {formatCash(c.counted)}</p>
                    </div>
                    <p className={`text-sm font-semibold whitespace-nowrap ${VERDICT_COLOR[v.kind]}`}>{v.text}</p>
                  </div>
                  {earlier.length > 0 && (
                    <p className="text-[11px] text-amber-600">Counted {earlier.length + 1} times. Before: {earlier.map((e) => `${formatCash(e.counted)} (${verdict(e.difference).text.toLowerCase()}${e.reason ? `, reason: ${e.reason}` : ""})`).join(", ")}</p>
                  )}
                  {c.reason && <p className="text-xs text-muted-foreground break-words">Reason: {c.reason}</p>}
                  <details>
                    <summary className="text-xs text-brand cursor-pointer">Details</summary>
                    <div className="mt-2 space-y-2">
                      {c.expected !== null && <Breakdown opening={Number(c.opening)} expected={Number(c.expected)} parts={c.parts} late={Number(c.late)} />}
                      <p className="text-[11px] text-muted-foreground">Notes: {notes.join(", ") || "none"}</p>
                      {(v.kind === "short" || v.kind === "extra") && <ReasonBox countId={c.id} saved={c.reason} />}
                    </div>
                  </details>
                </div>
              );
            })}
          </div>

          <div className="bg-card border border-border rounded-lg">
            <h2 className="text-sm font-semibold text-foreground p-3 border-b border-border">Cash moved</h2>
            {moves.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">Nothing in this month.</p>
            ) : (
              <ul className="divide-y divide-border">
                {moves.map((x) => {
                  const k = moveKind(x.kind);
                  return (
                    <li key={x.id} className="flex items-start justify-between gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="text-foreground">{k.label}{x.cancelled_at && <span className="text-red-600"> (cancelled)</span>}</p>
                        <p className="text-[11px] text-muted-foreground break-words">{[when(x.created_at), x.created_name, x.note].filter(Boolean).join(" · ")}</p>
                      </div>
                      <span className={`font-medium whitespace-nowrap ${x.cancelled_at ? "line-through text-muted-foreground" : "text-foreground"}`}>{k.out ? "-" : "+"}{formatCash(x.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="p-3 border-t border-border text-[11px] text-muted-foreground">Bank and owner entries are in your accounts. Repair cash is not, because repairs are not in the accounts yet.</p>
          </div>
        </>
      )}
    </div>
  );
}
