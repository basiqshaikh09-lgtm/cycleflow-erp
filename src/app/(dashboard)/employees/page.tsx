import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import EmployeeRowActions from "./employee-row-actions";

export default async function EmployeesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: employees } = await supabase
    .from("employees")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Employees</h1>
          <p className="text-slate-500 text-sm md:text-base">Manage your team.</p>
        </div>

        <Link
          href="/employees/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
        >
          + Add Employee
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!employees || employees.length === 0 ? (
          <p className="text-slate-600 p-8">
            No employees yet. Click "Add Employee" to create your first one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Name</th>
                  <th className="p-4 whitespace-nowrap">Department</th>
                  <th className="p-4 whitespace-nowrap">Designation</th>
                  <th className="p-4 whitespace-nowrap">Status</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{e.name}</td>
                    <td className="p-4 whitespace-nowrap">{e.department ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{e.designation ?? "—"}</td>
                    <td className="p-4 capitalize whitespace-nowrap">{e.status}</td>
                    <td className="p-4">
                      <EmployeeRowActions employeeId={e.id} employeeName={e.name} />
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