import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import CustomerRowActions from "./customer-row-actions";

const PAGE_SIZE = 20;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Customers</h1>
          <p className="text-muted-foreground text-sm md:text-base">{count ?? 0} total customers.</p>
        </div>
        <Link href="/customers/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + Add Customer
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!customers || customers.length === 0 ? (
          <p className="text-muted-foreground p-8">No customers yet. Click "Add Customer" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Name</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Phone</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Email</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Pending Amount</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Loyalty Points</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{c.name}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{c.phone ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{c.email ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      {c.pending_amount > 0 ? (
                        <span className="text-red-600 font-medium">₹{c.pending_amount}</span>
                      ) : (
                        <span className="text-foreground">₹0</span>
                      )}
                    </td>
                    <td className="p-4 whitespace-nowrap text-foreground">{c.loyalty_points}</td>
                    <td className="p-4">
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
          {page > 1 && <Link href={`/customers?page=${page - 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Previous</Link>}
          <span className="px-4 py-2 text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/customers?page=${page + 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}