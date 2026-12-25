import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { isFinancialRole } from "@/lib/report-access";
import CashMoved, { type CashMove } from "./cash-moved";
import CountForm from "./count-form";

export default async function CloseDayPage() {
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Close the Day")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don&apos;t have access to the cash count.</p></div>;
  }
  const office = isFinancialRole(role);
  // This answer never holds the amount that should be in the drawer.
  const { data, error } = await supabase.rpc("get_cash_day", { p_organization_id: org.id });
  const day = (data ?? {}) as { last?: { counted_at: string; counted_name: string | null } | null; moves?: CashMove[] };

  return (
    <div className="max-w-xl space-y-3 pb-16">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Close the Day</h1>
          <p className="text-muted-foreground text-xs">Count the cash in the drawer. CycleFlow then says if it is right.</p>
        </div>
        {office && <Link prefetch={false} href="/close-day/history" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground whitespace-nowrap">Past counts</Link>}
      </div>

      {error ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load the cash count. Please try again.</p></div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {day.last
              ? `Last counted ${new Date(day.last.counted_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${day.last.counted_name ? ` by ${day.last.counted_name}` : ""}.`
              : "This is the first count. It is only the starting point, so there is nothing to compare yet. From the next count, CycleFlow tells you the difference."}
          </p>
          <CashMoved orgId={org.id} moves={day.moves ?? []} office={office} />
          <CountForm orgId={org.id} />
        </>
      )}
    </div>
  );
}
