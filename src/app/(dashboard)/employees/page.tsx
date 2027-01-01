import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import EmployeeRowActions from "./employee-row-actions";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Employees")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Employees.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: employees, count } = await supabase
    .from("employees")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false }).order("id")
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Employees</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total employees · tap a name for pay and attendance</p>
        </div>
        <div className="flex gap-2">
          <Link prefetch={false} href="/employees/attendance" className="flex-1 sm:flex-none border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Mark attendance
          </Link>
          <Link prefetch={false} href="/employees/add" className="flex-1 sm:flex-none bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
            + Add Employee
          </Link>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!employees || employees.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No employees yet. Click "Add Employee" to create your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Name</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Department</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Designation</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                      <Link prefetch={false} href={`/employees/${e.id}`} className="text-brand hover:underline">{e.name}</Link>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{e.department ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{e.designation ?? "—"}</td>
                    <td className="px-3 py-1.5 capitalize whitespace-nowrap text-foreground">{e.status}</td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2.5">
                      <Link prefetch={false} href={`/employees/${e.id}`} className="border border-border rounded-md px-2 py-1 text-[11px] text-foreground whitespace-nowrap">Pay &amp; attendance</Link>
                      <EmployeeRowActions employeeId={e.id} employeeName={e.name} canDelete={isAdmin} />
                      </div>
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
          {page > 1 && <Link prefetch={false} href={`/employees?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link prefetch={false} href={`/employees?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}