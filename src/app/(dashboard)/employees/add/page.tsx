"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createEmployee } from "@/services/employee.service";

export default function AddEmployeePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!org) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { error } = await createEmployee({
      organization_id: org.id,
      name: form.get("name") as string,
      department: (form.get("department") as string) || undefined,
      designation: (form.get("designation") as string) || undefined,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Employee added.");
    router.push("/employees");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Employee</h1>
        <p className="text-slate-500">Add a team member.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" placeholder="Full Name" required className="w-full border rounded-lg p-3" />
        <input name="department" placeholder="Department (optional)" className="w-full border rounded-lg p-3" />
        <input name="designation" placeholder="Designation (e.g. Mechanic, Sales Staff)" className="w-full border rounded-lg p-3" />

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Saving..." : "Save Employee"}
        </button>
      </form>
    </div>
  );
}