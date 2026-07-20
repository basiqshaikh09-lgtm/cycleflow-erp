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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Suppliers</h1>
          <p className="text-slate-500">Manage your supplier relationships.</p>
        </div>

        <Link
          href="/suppliers/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          + Add Supplier
        </Link>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!suppliers || suppliers.length === 0 ? (
          <p className="text-slate-600 p-8">
            No suppliers yet. Click "Add Supplier" to create your first one.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Contact Person</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Outstanding Amount</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-4 font-medium">{s.name}</td>
                  <td className="p-4">{s.contact_person ?? "—"}</td>
                  <td className="p-4">{s.phone ?? "—"}</td>
                  <td className="p-4">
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
        )}
      </div>
    </div>
  );
}