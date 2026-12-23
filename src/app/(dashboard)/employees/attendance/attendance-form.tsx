"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

const CHOICES = [
  { value: "present", label: "Present", on: "bg-green-600 text-white border-green-600" },
  { value: "half_day", label: "Half day", on: "bg-amber-500 text-white border-amber-500" },
  { value: "absent", label: "Absent", on: "bg-red-600 text-white border-red-600" },
  { value: "leave", label: "Leave", on: "bg-sky-600 text-white border-sky-600" },
];

type Emp = { id: string; name: string; designation: string | null; status: string };

export default function AttendanceForm({ orgId, day, employees, initial }: { orgId: string; day: string; employees: Emp[]; initial: Record<string, string> }) {
  const router = useRouter();
  const supabase = createClient();
  const [marks, setMarks] = useState<Record<string, string>>(initial);
  const [saving, setSaving] = useState(false);

  const unmarked = employees.filter((e) => !marks[e.id]).length;

  function toggle(id: string, value: string) {
    setMarks((m) => ({ ...m, [id]: m[id] === value ? "" : value }));
  }

  function allPresent() {
    setMarks((m) => {
      const next = { ...m };
      for (const e of employees) if (!next[e.id]) next[e.id] = "present";
      return next;
    });
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    const entries = employees.map((e) => ({ employee_id: e.id, status: marks[e.id] ?? "" }));
    const { error } = await supabase.rpc("mark_attendance", { p_organization_id: orgId, p_day: day, p_entries: entries });
    setSaving(false);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Attendance saved.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{unmarked === 0 ? "Everyone is marked." : `${unmarked} not marked yet`}</p>
        <button type="button" onClick={allPresent} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Mark the rest Present</button>
      </div>

      <div className="bg-card border border-border rounded-lg divide-y divide-border">
        {employees.map((e) => (
          <div key={e.id} className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{e.name}</p>
              <p className="text-[11px] text-muted-foreground">{e.designation ?? ""}{e.status === "on_leave" ? " · on leave" : ""}</p>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:flex">
              {CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => toggle(e.id, c.value)}
                  className={`border rounded-md px-2 py-2 sm:py-1.5 text-xs font-medium ${marks[e.id] === c.value ? c.on : "border-border text-foreground bg-background"}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <button type="button" onClick={save} disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-60">
        {saving ? "Saving..." : "Save attendance"}
      </button>
    </div>
  );
}
