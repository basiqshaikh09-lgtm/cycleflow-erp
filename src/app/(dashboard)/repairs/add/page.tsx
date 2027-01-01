"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { createRepairTicket } from "@/services/repair.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import QuickAddCustomer from "@/components/quick-add-customer";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Customer { id: string; name: string; }
interface Employee { id: string; name: string; }

export default function NewRepairPage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);

      // both lists at the same time
      supabase.from("employees").select("id, name").eq("organization_id", id).neq("status", "terminated").order("name").then(({ data }) => setEmployees(data ?? []));
      try {
        setCustomers(await fetchAll<Customer>((from, to) => supabase.from("customers").select("id, name").eq("organization_id", id).order("name").order("id").range(from, to)));
      } catch {
        toast.error("Could not load the full list. Please refresh the page.");
      }
    }
    loadData();
  }, []);

  function handleCustomerCreated(newCustomer: { id: string; name: string }) {
    setCustomers((prev) => [...prev, newCustomer]);
    setCustomerId(newCustomer.id);
    setShowQuickAdd(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!customerId) {
      toast.error("Select or add a customer first.");
      return;
    }

    if (!orgId) {
      toast.error("No organization found.");
      return;
    }

    setLoading(true);

    const form = new FormData(e.currentTarget);

    try {
      const ticket = await createRepairTicket(supabase, {
        organizationId: orgId,
        customerId,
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
      toast.error(getFriendlyErrorMessage(err));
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
        <div>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs mb-1.5">
            <option value="">Select customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {orgId && (
            showQuickAdd ? (
              <QuickAddCustomer organizationId={orgId} onCreated={handleCustomerCreated} />
            ) : (
              <button type="button" onClick={() => setShowQuickAdd(true)} className="w-full flex items-center justify-center gap-1.5 border border-dashed border-border rounded-md p-2 text-xs text-muted-foreground hover:text-foreground hover:border-foreground">
                Not an existing customer? + New customer
              </button>
            )
          )}
        </div>

        <input name="cycle_details" placeholder="Cycle Details (brand, model, color)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <textarea name="problem" placeholder="Problem description" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="mechanic_id" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="">Unassigned</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>

        <div className="grid grid-cols-3 gap-2">
          <input name="estimated_cost" type="number" min="0" step="0.01" placeholder="Est. Cost" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="labor_cost" type="number" min="0" step="0.01" placeholder="Labour (incl. GST)" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="warranty_days" type="number" min="0" placeholder="Warranty (days)" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Creating..." : "Create Repair Ticket"}
        </button>
      </form>
    </div>
  );
}