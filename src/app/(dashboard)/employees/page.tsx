import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function EmployeesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: employees } = await supabase
    .from("employees")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Employees</h1>
          <p className="text-slate-500">Manage your team.</p>
        </div>

        <Link
          href="/employees/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          + Add Employee
        </Link>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!employees || employees.length === 0 ? (
          <p className="text-slate-600 p-8">
            No employees yet. Click "Add Employee" to create your first one.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Department</th>
                <th className="p-4">Designation</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-t">
                  <td className="p-4 font-medium">{e.name}</td>
                  <td className="p-4">{e.department ?? "—"}</td>
                  <td className="p-4">{e.designation ?? "—"}</td>
                  <td className="p-4 capitalize">{e.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}