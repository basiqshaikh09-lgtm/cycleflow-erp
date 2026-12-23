import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import AttendanceForm from "./attendance-form";

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Employees")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Employees.</p></div>;
  }

  const today = todayIST();
  const params = await searchParams;
  const asked = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "") ? params.date! : today;
  const day = asked > today ? today : asked;

  const [{ data: employees }, { data: marks }] = await Promise.all([
    supabase.from("employees").select("id, name, designation, status").eq("organization_id", org.id).neq("status", "terminated").order("name"),
    supabase.from("employee_attendance").select("employee_id, status").eq("organization_id", org.id).eq("day", day),
  ]);
  const initial: Record<string, string> = {};
  for (const m of marks ?? []) initial[m.employee_id] = m.status;

  const label = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/employees" className="text-xs text-brand">← Back to Employees</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Attendance</h1>
        <p className="text-muted-foreground text-xs">Tap one choice for each employee, then Save.</p>
      </div>

      <div className="flex items-center justify-between gap-2 bg-card border border-border rounded-lg p-2">
        <Link prefetch={false} href={`/employees/attendance?date=${shiftDay(day, -1)}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">← Prev</Link>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">{label}</p>
          {day === today && <p className="text-[11px] text-muted-foreground">Today</p>}
        </div>
        {day < today ? (
          <Link prefetch={false} href={`/employees/attendance?date=${shiftDay(day, 1)}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next →</Link>
        ) : (
          <span className="px-3 py-1.5 text-xs text-muted-foreground opacity-40">Next →</span>
        )}
      </div>

      {!employees || employees.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">No active employees. Add one on the Employees page first.</p></div>
      ) : (
        <AttendanceForm key={day} orgId={org.id} day={day} employees={employees} initial={initial} />
      )}
    </div>
  );
}
