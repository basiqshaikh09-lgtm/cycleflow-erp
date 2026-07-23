"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function EditEmployeeForm({ employee }: { employee: any }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("employees")
      .update({
        name: form.get("name") as string,
        department: (form.get("department") as string) || null,
        designation: (form.get("designation") as string) || null,
        status: form.get("status") as string,
      })
      .eq("id", employee.id);

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Employee updated.");
    router.push("/employees");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Edit Employee</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" defaultValue={employee.name} placeholder="Full Name" required className="w-full border rounded-lg p-3" />
        <input name="department" defaultValue={employee.department ?? ""} placeholder="Department" className="w-full border rounded-lg p-3" />
        <input name="designation" defaultValue={employee.designation ?? ""} placeholder="Designation" className="w-full border rounded-lg p-3" />

        <select name="status" defaultValue={employee.status} className="w-full border rounded-lg p-3">
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="terminated">Terminated</option>
        </select>

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}