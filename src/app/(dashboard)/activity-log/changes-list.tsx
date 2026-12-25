import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describeChange, describeDeleted, type AuditChange } from "@/lib/audit-text";
import { SHOW_CASH_COUNT } from "@/lib/features";
import AutoFilters from "@/components/auto-filters";

const PAGE_SIZE = 50;
const WHAT: { value: string; label: string; entities: string[] }[] = [
  { value: "products", label: "Products and prices", entities: ["product", "coupon"] },
  { value: "stock", label: "Stock changed by hand", entities: ["stock", "warehouse"] },
  { value: "bills", label: "Bills and repairs", entities: ["bill", "repair", "offline bill", "customer details on bills", "supplier details on bills", "product details on bills"] },
  ...(SHOW_CASH_COUNT ? [{ value: "cash", label: "Cash count and cash moved", entities: ["cash", "cash count", "cash moved"] }] : []),
  { value: "parties", label: "Customers and suppliers", entities: ["customer", "supplier"] },
  { value: "people", label: "Employees, pay and team", entities: ["employee", "employee pay", "team member", "salary payment", "advance payment", "bonus payment"] },
  { value: "settings", label: "Settings, opening balances, month lock", entities: ["shop settings", "opening balances", "month lock"] },
];
const COLOR: Record<string, string> = { deleted: "text-red-600", cancelled: "text-red-600", unlocked: "text-amber-600", locked: "text-green-600" };

export default async function ChangesList({ supabase, orgId, page, what }: { supabase: SupabaseClient; orgId: string; page: number; what: string }) {
  const filter = WHAT.find((w) => w.value === what);
  let query = supabase.from("audit_log").select("id, at, user_name, action, entity, entity_name, changes, note").eq("organization_id", orgId);
  if (filter) query = query.in("entity", filter.entities);
  // one extra row tells us whether there is a next page
  const { data, error } = await query.order("id", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const rows = (data ?? []).slice(0, PAGE_SIZE);
  const more = (data ?? []).length > PAGE_SIZE;
  const link = (p: number) => `/activity-log?page=${p}${filter ? `&what=${filter.value}` : ""}`;

  return (
    <>
      <AutoFilters fields={[{ name: "what", type: "select", placeholder: "Everything", options: WHAT.map(({ value, label }) => ({ value, label })) }]} />
      <div className="rounded-lg border border-border bg-card divide-y divide-border">
        {error ? (
          <p className="text-red-600 p-6 text-xs">Could not load the history. Please try again.</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">Nothing yet. Changes are recorded from 25 Dec 2026.</p>
        ) : (
          rows.map((r) => {
            const changes = (Array.isArray(r.changes) ? r.changes : []) as AuditChange[];
            const detail = r.action === "deleted" ? describeDeleted(changes) : changes.map(describeChange).join(" · ");
            return (
              <div key={r.id} className="p-3 text-xs flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1">
                <div className="min-w-0">
                  <p className="text-foreground">
                    <span className={`font-semibold capitalize ${COLOR[r.action] ?? ""}`}>{r.action}</span> {r.entity === "month lock" ? "months" : r.entity}{r.entity_name ? <>: <span className="font-medium">{r.entity_name}</span></> : null}
                  </p>
                  {detail && <p className="text-muted-foreground break-words">{detail}</p>}
                  {r.note && <p className="text-muted-foreground break-words">Reason: {r.note}</p>}
                </div>
                <p className="text-[11px] text-muted-foreground sm:text-right whitespace-nowrap">
                  {r.user_name ?? "System"} · {new Date(r.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
              </div>
            );
          })
        )}
      </div>
      {(page > 1 || more) && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link prefetch={false} href={link(page - 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Newer</Link>}
          {more && <Link prefetch={false} href={link(page + 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Older</Link>}
        </div>
      )}
    </>
  );
}
