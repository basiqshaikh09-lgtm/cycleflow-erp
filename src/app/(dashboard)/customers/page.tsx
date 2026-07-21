import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import CustomerRowActions from "./customer-row-actions";

export default async function CustomersPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: customers } = await supabase
    .from("customers")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Customers</h1>
          <p className="text-slate-500 text-sm md:text-base">
            Manage your customer relationships.
          </p>
        </div>

        <Link
          href="/customers/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
        >
          + Add Customer
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!customers || customers.length === 0 ? (
          <p className="text-slate-600 p-8">
            No customers yet. Click "Add Customer" to create your first one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Name</th>
                  <th className="p-4 whitespace-nowrap">Phone</th>
                  <th className="p-4 whitespace-nowrap">Email</th>
                  <th className="p-4 whitespace-nowrap">Pending Amount</th>
                  <th className="p-4 whitespace-nowrap">Loyalty Points</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{c.name}</td>
                    <td className="p-4 whitespace-nowrap">{c.phone ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{c.email ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      {c.pending_amount > 0 ? (
                        <span className="text-red-600 font-medium">
                          ₹{c.pending_amount}
                        </span>
                      ) : (
                        "₹0"
                      )}
                    </td>
                    <td className="p-4 whitespace-nowrap">{c.loyalty_points}</td>
                    <td className="p-4">
                      <CustomerRowActions customerId={c.id} customerName={c.name} />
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