import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import SupplierRowActions from "./supplier-row-actions";

export default async function SuppliersPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: suppliers } = await supabase
    .from("suppliers")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Suppliers</h1>
          <p className="text-slate-500 text-sm md:text-base">
            Manage your supplier relationships.
          </p>
        </div>

        <Link
          href="/suppliers/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
        >
          + Add Supplier
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!suppliers || suppliers.length === 0 ? (
          <p className="text-slate-600 p-8">
            No suppliers yet. Click "Add Supplier" to create your first one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Name</th>
                  <th className="p-4 whitespace-nowrap">Contact Person</th>
                  <th className="p-4 whitespace-nowrap">Phone</th>
                  <th className="p-4 whitespace-nowrap">Outstanding Amount</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{s.name}</td>
                    <td className="p-4 whitespace-nowrap">{s.contact_person ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{s.phone ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      {s.outstanding_amount > 0 ? (
                        <span className="text-red-600 font-medium">
                          ₹{s.outstanding_amount}
                        </span>
                      ) : (
                        "₹0"
                      )}
                    </td>
                    <td className="p-4">
                      <SupplierRowActions supplierId={s.id} supplierName={s.name} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}