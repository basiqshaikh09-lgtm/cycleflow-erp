import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import ResolveButton from "./resolve-button";

export default async function AccountingIssuesPage() {
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Reports")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Reports.</p></div>;
  }

  const { data: issues } = await supabase
    .from("accounting_failures")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  const unresolved = (issues ?? []).filter((i) => !i.resolved);
  const resolved = (issues ?? []).filter((i) => i.resolved);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Accounting Sync Issues</h1>
        <p className="text-muted-foreground text-xs">
          Sales, purchases, and expenses always save correctly even when this happens — this only tracks the rare case where the underlying ledger entry didn't post, so your books can be double-checked.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {unresolved.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No unresolved issues — accounting is fully in sync.</p>
        ) : (
          <div className="divide-y divide-border">
            {unresolved.map((issue) => (
              <div key={issue.id} className="p-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-foreground capitalize">{issue.reference_type} — {issue.reference_id.slice(0, 8)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{issue.error_message}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(issue.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
                </div>
                <ResolveButton issueId={issue.id} />
              </div>
            ))}
          </div>
        )}
      </div>

      {resolved.length > 0 && (
        <div>
          <h2 className="text-xs font-semibold text-muted-foreground mb-1">Resolved ({resolved.length})</h2>
          <div className="rounded-lg border border-border bg-card divide-y divide-border">
            {resolved.slice(0, 10).map((issue) => (
              <div key={issue.id} className="p-3 opacity-60">
                <p className="text-xs font-medium text-foreground capitalize">{issue.reference_type} — {issue.reference_id.slice(0, 8)}</p>
                <p className="text-[10px] text-muted-foreground">{new Date(issue.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}