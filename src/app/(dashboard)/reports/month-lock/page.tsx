import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { isFinancialRole } from "@/lib/report-access";
import { todayIST } from "@/lib/dates";
import { monthEnds, monthName } from "@/lib/month-lock";
import LockForm from "./lock-form";

export default async function MonthLockPage() {
  const { supabase, org, role } = await getCurrentOrg();
  if (!isFinancialRole(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see Month Lock.</p></div>;
  }
  const { data: lock, error } = await supabase.from("period_locks").select("locked_through, updated_at").eq("organization_id", org.id).maybeSingle();
  const through = (lock?.locked_through as string | undefined) ?? null;

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <Link prefetch={false} href="/reports" className="text-xs text-brand">← Back to Reports</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Month Lock</h1>
        <p className="text-muted-foreground text-xs">After a month&apos;s GST is filed, lock it. Then nothing dated in that month can be added, changed or removed.</p>
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load the month lock. Please try again.</p></div>
      ) : (
        <>
          <div className={`rounded-lg border p-4 ${through ? "border-green-600/40 bg-green-50 dark:bg-green-950/30" : "border-border bg-card"}`}>
            <p className="text-sm font-semibold text-foreground">{through ? `Locked up to the end of ${monthName(through)}` : "No month is locked"}</p>
            {lock?.updated_at && <p className="text-[11px] text-muted-foreground mt-0.5">Last changed {new Date(lock.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}. Who changed it is in the Activity Log.</p>}
          </div>
          {role === "owner" || role === "admin" ? (
            <LockForm orgId={org.id} through={through} canUnlock={role === "owner"} months={monthEnds(todayIST(), 24)} />
          ) : (
            <p className="text-xs text-muted-foreground">Only the owner or an admin can lock a month.</p>
          )}
          <div className="bg-card border border-border rounded-lg p-4 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">Still allowed on a locked month</p>
            <p>Collecting or paying old dues, taking a return on an old bill, and writing off a balance. These are dated today, so they count in this month.</p>
            <p>Check the Trial Balance and GST page before you lock.</p>
          </div>
        </>
      )}
    </div>
  );
}
