import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import SupplierRowActions from "./supplier-row-actions";

const PAGE_SIZE = 20;

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Suppliers")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Suppliers.</p></div>;
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: suppliers, count } = await supabase
    .from("suppliers")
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
          <h1 className="text-xl font-bold text-foreground">Suppliers</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total suppliers</p>
        </div>
        <Link href="/suppliers/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + Add Supplier
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!suppliers || suppliers.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No suppliers yet. Click "Add Supplier" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Contact Person</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Phone</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Outstanding</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{s.name}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{s.contact_person ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{s.phone ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {s.outstanding_amount > 0 ? (
                        <span className="text-red-600 font-medium">₹{s.outstanding_amount}</span>
                      ) : (
                        <span className="text-foreground">₹0</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <SupplierRowActions supplierId={s.id} supplierName={s.name} canDelete={isAdmin} />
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
          {page > 1 && <Link href={`/suppliers?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/suppliers?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}