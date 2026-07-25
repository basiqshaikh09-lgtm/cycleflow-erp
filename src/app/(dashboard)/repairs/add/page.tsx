"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createRepairTicket } from "@/services/repair.service";

interface Customer { id: string; name: string; }
interface Employee { id: string; name: string; }

export default function NewRepairPage() {
  const router = useRouter();
  const supabase = createClient();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
      if (!org) return;

      const { data: customerData } = await supabase.from("customers").select("id, name").eq("organization_id", org.id).order("name");
      setCustomers(customerData ?? []);

      const { data: employeeData } = await supabase.from("employees").select("id, name").eq("organization_id", org.id).order("name");
      setEmployees(employeeData ?? []);
    }
    loadData();
  }, []);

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

    try {
      const ticket = await createRepairTicket(supabase, {
        organizationId: org.id,
        customerId: form.get("customer_id") as string,
        cycleDetails: (form.get("cycle_details") as string) || undefined,
        problem: form.get("problem") as string,
        mechanicId: (form.get("mechanic_id") as string) || undefined,
        estimatedCost: form.get("estimated_cost") ? Number(form.get("estimated_cost")) : undefined,
        laborCost: Number(form.get("labor_cost")) || 0,
        warrantyDays: Number(form.get("warranty_days")) || 0,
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
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">New Repair Ticket</h1>
        <p className="text-muted-foreground text-xs">Log a new repair job</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <select name="customer_id" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="">Select customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <input name="cycle_details" placeholder="Cycle Details (brand, model, color)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <textarea name="problem" placeholder="Problem description" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="mechanic_id" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="">Unassigned</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>

        <div className="grid grid-cols-3 gap-2">
          <input name="estimated_cost" type="number" step="0.01" placeholder="Est. Cost" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="labor_cost" type="number" step="0.01" placeholder="Labor Cost" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="warranty_days" type="number" placeholder="Warranty (days)" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Creating..." : "Create Repair Ticket"}
        </button>
      </form>
    </div>
  );
}