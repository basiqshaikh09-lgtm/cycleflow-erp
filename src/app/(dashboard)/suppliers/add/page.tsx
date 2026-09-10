"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSupplier } from "@/services/supplier.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";

export default function AddSupplierPage() {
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
      setAllowed(canAccess(membership?.role ?? null, "Suppliers"));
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

    const { error } = await createSupplier({
      organization_id: orgId,
      name: form.get("name") as string,
      contact_person: (form.get("contact_person") as string) || undefined,
      email: (form.get("email") as string) || undefined,
      phone: (form.get("phone") as string) || undefined,
      gst: (form.get("gst") as string) || undefined,
      pan: (form.get("pan") as string) || undefined,
      address: (form.get("address") as string) || undefined,
      bank_account_name: (form.get("bank_account_name") as string) || undefined,
      bank_account_number: (form.get("bank_account_number") as string) || undefined,
      bank_ifsc: (form.get("bank_ifsc") as string) || undefined,
      state: (form.get("state") as string) || undefined,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Supplier created.");
    router.push("/suppliers");
    router.refresh();
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to add suppliers.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Supplier</h1>
        <p className="text-muted-foreground text-xs">Create a new supplier record</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Supplier / Company Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="contact_person" placeholder="Contact Person" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" placeholder="Phone Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" type="email" placeholder="Email (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="gst" placeholder="GST Number (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="pan" placeholder="PAN (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" placeholder="Address (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="state" placeholder="State (for accurate GST reporting)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <div className="grid grid-cols-2 gap-2">
          <input name="bank_account_name" placeholder="Bank Account Name" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="bank_account_number" placeholder="Account Number" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>
        <input name="bank_ifsc" placeholder="IFSC Code" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Supplier"}
        </button>
      </form>
    </div>
  );
}