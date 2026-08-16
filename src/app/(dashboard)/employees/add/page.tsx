"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createEmployee } from "@/services/employee.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";

export default function AddEmployeePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    async function checkAccess() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }
      const orgId = await getMyActiveOrgId(supabase);
      if (!orgId) { setChecking(false); return; }
      const { data: membership } = await supabase
        .from("org_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("organization_id", orgId)
        .maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Employees"));
      setChecking(false);
    }
    checkAccess();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { error } = await createEmployee({
      organization_id: orgId,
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

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to add employees.</p>
      </div>
    );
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