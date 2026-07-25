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

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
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
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Employee</h1>
        <p className="text-muted-foreground text-xs">Add a team member</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Full Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="department" placeholder="Department (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="designation" placeholder="Designation (e.g. Mechanic, Sales Staff)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Employee"}
        </button>
      </form>
    </div>
  );
}