import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { todayIST } from "@/lib/dates";
import { formatMoney, roundMoney } from "@/lib/money";
import PaySettingsForm from "./pay-settings-form";
import PaymentForm from "./payment-form";
import CancelPaymentButton from "./cancel-payment-button";

const STATUS_STYLE: Record<string, string> = {
  present: "bg-green-600 text-white",
  half_day: "bg-amber-500 text-white",
  absent: "bg-red-600 text-white",
  leave: "bg-sky-600 text-white",
};
const KIND_LABEL: Record<string, string> = { salary: "Salary", advance: "Advance", bonus: "Bonus" };
const METHOD_LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank transfer" };

function monthShift(ym: string, by: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Employees")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Employees.</p></div>;
  }

  const canCancel = role === "owner" || role === "admin";
  const today = todayIST();
  const sp = await searchParams;
  const thisMonth = today.slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") && sp.month! <= thisMonth ? sp.month! : thisMonth;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, "0")}`;

  const { data: employee } = await supabase.from("employees").select("*").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (!employee) notFound();

  const [{ data: pay }, { data: attendance }, { data: payments }, { data: openAdvances }] = await Promise.all([
    supabase.from("employee_pay").select("pay_type, pay_rate").eq("employee_id", id).maybeSingle(),
    supabase.from("employee_attendance").select("day, status").eq("employee_id", id).gte("day", monthStart).lte("day", monthEnd),
    supabase.from("employee_payments").select("id, kind, amount, pay_date, for_month, payment_method, note, cut_by, cancelled_at, cancel_reason").eq("employee_id", id).order("pay_date", { ascending: false }).order("created_at", { ascending: false }).limit(60),
    supabase.from("employee_payments").select("amount, pay_date").eq("employee_id", id).eq("kind", "advance").is("cut_by", null).is("cancelled_at", null),
  ]);

  const byDay = new Map<string, string>();
  for (const a of attendance ?? []) byDay.set(a.day, a.status);
  const count = (s: string) => (attendance ?? []).filter((a) => a.status === s).length;
  const present = count("present"), half = count("half_day"), absent = count("absent"), leave = count("leave");
  const daysWorked = present + half / 2;

  const payType = pay?.pay_type ?? "monthly";
  const payRate = Number(pay?.pay_rate ?? 0);
  const reference = payType === "daily" ? roundMoney(daysWorked * payRate) : payRate;
  const advancesToCut = roundMoney((openAdvances ?? []).reduce((s, a) => s + Number(a.amount), 0));

  const monthPayments = (payments ?? []).filter((p) => !p.cancelled_at && p.pay_date >= monthStart && p.pay_date <= monthEnd);
  const paidThisMonth = roundMoney(monthPayments.reduce((s, p) => s + Number(p.amount), 0));
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday

  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <Link prefetch={false} href="/employees" className="text-xs text-brand">← Back to Employees</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">{employee.name}</h1>
          <p className="text-muted-foreground text-xs capitalize">{[employee.designation, employee.department, String(employee.status).replace("_", " ")].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex gap-2">
          <Link prefetch={false} href="/employees/attendance" className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Mark attendance</Link>
          <Link prefetch={false} href={`/employees/${id}/edit`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Edit details</Link>
        </div>
      </div>

      <PaySettingsForm employeeId={id} payType={payType} payRate={payRate} />

      {/* attendance for the month */}
      <div className="bg-card border border-border rounded-lg p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Link prefetch={false} href={`/employees/${id}?month=${monthShift(month, -1)}`} className="border border-border rounded-md px-2.5 py-1 text-xs text-foreground">←</Link>
          <p className="text-sm font-semibold text-foreground">Attendance · {monthLabel}</p>
          {month < thisMonth ? (
            <Link prefetch={false} href={`/employees/${id}?month=${monthShift(month, 1)}`} className="border border-border rounded-md px-2.5 py-1 text-xs text-foreground">→</Link>
          ) : <span className="px-2.5 py-1 text-xs opacity-30 text-foreground">→</span>}
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-md bg-muted p-2"><p className="text-base font-bold text-foreground">{present}</p><p className="text-[11px] text-muted-foreground">Present</p></div>
          <div className="rounded-md bg-muted p-2"><p className="text-base font-bold text-foreground">{half}</p><p className="text-[11px] text-muted-foreground">Half day</p></div>
          <div className="rounded-md bg-muted p-2"><p className="text-base font-bold text-foreground">{absent}</p><p className="text-[11px] text-muted-foreground">Absent</p></div>
          <div className="rounded-md bg-muted p-2"><p className="text-base font-bold text-foreground">{leave}</p><p className="text-[11px] text-muted-foreground">Leave</p></div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i}>{d}</div>)}
          {Array.from({ length: firstWeekday }).map((_, i) => <div key={`b${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, "0")}`;
            const s = byDay.get(d);
            return (
              <Link prefetch={false} key={d} href={`/employees/attendance?date=${d}`} title={s ? s.replace("_", " ") : "not marked"}
                className={`rounded py-1.5 text-xs ${s ? STATUS_STYLE[s] : d > today ? "opacity-30 text-foreground" : "bg-muted text-foreground"}`}>
                {i + 1}
              </Link>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">Days worked: {daysWorked} (half day counts as ½). Tap a date to change it.</p>
      </div>

      {/* pay summary + payment */}
      <div className="bg-card border border-border rounded-lg p-3 space-y-2">
        <p className="text-sm font-semibold text-foreground">Pay · {monthLabel}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="rounded-md bg-muted p-2">
            <p className="text-muted-foreground">For reference</p>
            <p className="font-semibold text-foreground">{payRate > 0 ? formatMoney(reference) : "Set pay above"}</p>
            <p className="text-[11px] text-muted-foreground">{payType === "daily" ? `${daysWorked} days × ${formatMoney(payRate)}` : "Monthly salary"}</p>
          </div>
          <div className="rounded-md bg-muted p-2">
            <p className="text-muted-foreground">Advance given, not yet cut</p>
            <p className={`font-semibold ${advancesToCut > 0 ? "text-amber-600" : "text-foreground"}`}>{formatMoney(advancesToCut)}</p>
          </div>
          <div className="rounded-md bg-muted p-2">
            <p className="text-muted-foreground">Paid in {monthLabel.split(" ")[0]}</p>
            <p className="font-semibold text-foreground">{formatMoney(paidThisMonth)}</p>
            <p className="text-[11px] text-muted-foreground">salary + advances + bonuses</p>
          </div>
        </div>
      </div>

      <PaymentForm orgId={org.id} employeeId={id} today={today} month={month} advancesToCut={advancesToCut} />

      <div className="bg-card border border-border rounded-lg">
        <p className="text-sm font-semibold text-foreground p-3 pb-1">Payment history</p>
        {!payments || payments.length === 0 ? (
          <p className="text-muted-foreground text-xs p-3">No payments yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {payments.map((p) => (
              <div key={p.id} className="px-3 py-2 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {KIND_LABEL[p.kind] ?? p.kind}
                    {p.kind === "salary" && p.for_month ? ` for ${new Date(`${p.for_month}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" })}` : ""}
                    {p.cancelled_at && <span className="ml-1.5 text-[10px] rounded px-1.5 py-0.5 bg-red-100 text-red-700">Cancelled</span>}
                    {p.kind === "advance" && !p.cancelled_at && <span className={`ml-1.5 text-[10px] rounded px-1.5 py-0.5 ${p.cut_by ? "bg-muted text-muted-foreground" : "bg-amber-100 text-amber-800"}`}>{p.cut_by ? "cut from salary" : "not yet cut"}</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(`${p.pay_date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · {METHOD_LABEL[p.payment_method] ?? p.payment_method}{p.note ? ` · ${p.note}` : ""}{p.cancelled_at ? ` · Reason: ${p.cancel_reason}` : ""}
                  </p>
                </div>
                <div className="text-right whitespace-nowrap">
                  <p className={p.cancelled_at ? "line-through text-muted-foreground" : "font-semibold text-foreground"}>{formatMoney(p.amount)}</p>
                  {canCancel && !p.cancelled_at && <CancelPaymentButton paymentId={p.id} label={`${KIND_LABEL[p.kind] ?? p.kind} of ${formatMoney(p.amount)}`} />}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">Every payment is also saved in Expenses (Salary, Salary advance or Staff bonus), so it shows in Profit &amp; Loss, the Cash Book or Bank, and the Tally export. If a payment is wrong, the owner or an admin can cancel it and then record the right one.</p>
    </div>
  );
}
