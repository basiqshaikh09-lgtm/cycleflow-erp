"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createCustomer } from "@/services/customer.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";

export default function AddCustomerPage() {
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
      setAllowed(canAccess(membership?.role ?? null, "Customers"));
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

    const { error } = await createCustomer({
      organization_id: orgId,
      name: form.get("name") as string,
      email: (form.get("email") as string) || undefined,
      phone: (form.get("phone") as string) || undefined,
      address: (form.get("address") as string) || undefined,
      state: (form.get("state") as string) || undefined,
      gst: (form.get("gst") as string) || undefined,
      credit_limit: form.get("credit_limit") ? Number(form.get("credit_limit")) : undefined,
      pricing_tier: form.get("pricing_tier") as string,
      notes: (form.get("notes") as string) || undefined,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Customer created.");
    router.push("/customers");
    router.refresh();
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to add customers.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Customer</h1>
        <p className="text-muted-foreground text-xs">Create a new customer record</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Customer Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" placeholder="Phone Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" type="email" placeholder="Email (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" placeholder="Address (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="state" placeholder="State (important for correct GST — e.g. Karnataka)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="gst" placeholder="GST Number (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="credit_limit" type="number" step="0.01" placeholder="Credit Limit (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="pricing_tier" defaultValue="retail" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="retail">Retail</option>
          <option value="dealer">Dealer</option>
        </select>

        <textarea name="notes" placeholder="Notes (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Customer"}
        </button>
      </form>
    </div>
  );
}