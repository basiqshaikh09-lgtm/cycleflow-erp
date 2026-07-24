import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import EmployeeRowActions from "./employee-row-actions";

const PAGE_SIZE = 20;

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: employees, count } = await supabase
    .from("employees")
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
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Employees</h1>
          <p className="text-muted-foreground text-sm md:text-base">{count ?? 0} total employees.</p>
        </div>
        <Link href="/employees/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + Add Employee
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!employees || employees.length === 0 ? (
          <p className="text-muted-foreground p-8">No employees yet. Click "Add Employee" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Name</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Department</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Designation</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Status</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{e.name}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{e.department ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{e.designation ?? "—"}</td>
                    <td className="p-4 capitalize whitespace-nowrap text-foreground">{e.status}</td>
                    <td className="p-4">
                      <EmployeeRowActions employeeId={e.id} employeeName={e.name} canDelete={isAdmin} />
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
          {page > 1 && <Link href={`/employees?page=${page - 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Previous</Link>}
          <span className="px-4 py-2 text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/employees?page=${page + 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}