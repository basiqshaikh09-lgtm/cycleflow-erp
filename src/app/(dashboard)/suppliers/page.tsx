import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import SupplierRowActions from "./supplier-row-actions";

const PAGE_SIZE = 20;

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Suppliers</h1>
          <p className="text-muted-foreground text-sm md:text-base">{count ?? 0} total suppliers.</p>
        </div>
        <Link href="/suppliers/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + Add Supplier
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!suppliers || suppliers.length === 0 ? (
          <p className="text-muted-foreground p-8">No suppliers yet. Click "Add Supplier" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Name</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Contact Person</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Phone</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Outstanding Amount</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{s.name}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{s.contact_person ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{s.phone ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      {s.outstanding_amount > 0 ? (
                        <span className="text-red-600 font-medium">₹{s.outstanding_amount}</span>
                      ) : (
                        <span className="text-foreground">₹0</span>
                      )}
                    </td>
                    <td className="p-4">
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
          {page > 1 && <Link href={`/suppliers?page=${page - 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Previous</Link>}
          <span className="px-4 py-2 text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/suppliers?page=${page + 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}