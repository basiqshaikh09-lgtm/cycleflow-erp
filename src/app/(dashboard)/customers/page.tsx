import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import CustomerRowActions from "./customer-row-actions";

const PAGE_SIZE = 20;

const TIER_COLORS: Record<string, string> = {
  silver: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  gold: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  platinum: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  diamond: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
};

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Customers")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Customers.</p></div>;
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: customers, count } = await supabase
    .from("customers")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Customers</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total customers</p>
        </div>
        <div className="flex gap-2">
          <Link href="/crm/loyalty" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Loyalty Tiers
          </Link>
          <Link href="/customers/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
            + Add Customer
          </Link>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!customers || customers.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No customers yet. Click "Add Customer" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Phone</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Tier</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Points</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Pending</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{c.name}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{c.phone ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${TIER_COLORS[c.membership_tier ?? "silver"]}`}>
                        {c.membership_tier ?? "silver"}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{c.loyalty_points}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {c.pending_amount > 0 ? (
                        <span className="text-red-600 font-medium">₹{c.pending_amount}</span>
                      ) : (
                        <span className="text-foreground">₹0</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <CustomerRowActions customerId={c.id} customerName={c.name} canDelete={isAdmin} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link href={`/customers?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/customers?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}