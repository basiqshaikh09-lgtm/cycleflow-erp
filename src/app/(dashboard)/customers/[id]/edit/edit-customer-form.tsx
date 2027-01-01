"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { CorrectOldBills, correctOldBills } from "@/components/correct-old-bills";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import StateSelect from "@/components/state-select";

export default function EditCustomerForm({ customer }: { customer: any }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("customers")
      .update({
        name: form.get("name") as string,
        phone: (form.get("phone") as string) || null,
        email: (form.get("email") as string) || null,
        address: (form.get("address") as string) || null,
        state: (form.get("state") as string) || null,
        gst: (form.get("gst") as string) || null,
        credit_limit: form.get("credit_limit") ? Number(form.get("credit_limit")) : 0,
        pricing_tier: form.get("pricing_tier") as string,
        notes: (form.get("notes") as string) || null,
      })
      .eq("id", customer.id);

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    let extra = "";
    try {
      extra = await correctOldBills(supabase, form, "customer", customer.id);
    } catch (err) {
      toast.error(`Customer saved, but old bills were not corrected: ${getFriendlyErrorMessage(err)}`);
    }
    toast.success(`Customer updated.${extra}`);
    router.push("/customers");
    router.refresh();
  }

  return (
    <div className="bg-card border border-border rounded-lg p-5 space-y-3">
      <h1 className="text-xl font-bold text-foreground mb-2">Edit Customer</h1>

      <form onSubmit={handleSubmit} className="space-y-3">
        <input name="name" defaultValue={customer.name} placeholder="Customer Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" defaultValue={customer.phone ?? ""} placeholder="Phone Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" type="email" defaultValue={customer.email ?? ""} placeholder="Email" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" defaultValue={customer.address ?? ""} placeholder="Address" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <StateSelect defaultValue={customer.state ?? ""} placeholder="State (needed for correct GST)" />
        <input name="gst" defaultValue={customer.gst ?? ""} placeholder="GST Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="credit_limit" type="number" step="0.01" defaultValue={customer.credit_limit} placeholder="Credit Limit" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="pricing_tier" defaultValue={customer.pricing_tier ?? "retail"} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="retail">Retail</option>
          <option value="dealer">Dealer</option>
        </select>

        <textarea name="notes" defaultValue={customer.notes ?? ""} placeholder="Notes" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <CorrectOldBills what="the name, address, state and GST number" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}