"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createRepairTicket } from "@/services/repair.service";

interface Customer {
  id: string;
  name: string;
}

interface Employee {
  id: string;
  name: string;
}

export default function NewRepairPage() {
  const router = useRouter();
  const supabase = createClient();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: org } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!org) return;

      const { data: customerData } = await supabase
        .from("customers")
        .select("id, name")
        .eq("organization_id", org.id)
        .order("name");
      setCustomers(customerData ?? []);

      const { data: employeeData } = await supabase
        .from("employees")
        .select("id, name")
        .eq("organization_id", org.id)
        .order("name");
      setEmployees(employeeData ?? []);
    }
    loadData();
  }, []);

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

    try {
      const ticket = await createRepairTicket(supabase, {
        organizationId: org.id,
        customerId: form.get("customer_id") as string,
        cycleDetails: (form.get("cycle_details") as string) || undefined,
        problem: form.get("problem") as string,
        mechanicId: (form.get("mechanic_id") as string) || undefined,
        estimatedCost: form.get("estimated_cost")
          ? Number(form.get("estimated_cost"))
          : undefined,
        laborCost: Number(form.get("labor_cost")) || 0,
      });

      toast.success("Repair ticket created.");
      router.push(`/repairs/${ticket.id}`);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to create repair ticket.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">New Repair Ticket</h1>
        <p className="text-slate-500">Log a new repair job.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <select name="customer_id" required className="w-full border rounded-lg p-3">
          <option value="">Select customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <input name="cycle_details" placeholder="Cycle Details (brand, model, color)" className="w-full border rounded-lg p-3" />
        <textarea name="problem" placeholder="Problem description" required className="w-full border rounded-lg p-3" />

        <select name="mechanic_id" className="w-full border rounded-lg p-3">
          <option value="">Unassigned</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-4">
          <input name="estimated_cost" type="number" step="0.01" placeholder="Estimated Cost" className="border rounded-lg p-3" />
          <input name="labor_cost" type="number" step="0.01" placeholder="Labor Cost" className="border rounded-lg p-3" />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Creating..." : "Create Repair Ticket"}
        </button>
      </form>
    </div>
  );
}