"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { CorrectOldBills, correctOldBills } from "@/components/correct-old-bills";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import StateSelect from "@/components/state-select";

export default function EditSupplierForm({ supplier }: { supplier: any }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("suppliers")
      .update({
        name: form.get("name") as string,
        contact_person: (form.get("contact_person") as string) || null,
        phone: (form.get("phone") as string) || null,
        email: (form.get("email") as string) || null,
        gst: (form.get("gst") as string) || null,
        pan: (form.get("pan") as string) || null,
        address: (form.get("address") as string) || null,
        state: (form.get("state") as string) || null,
        bank_account_name: (form.get("bank_account_name") as string) || null,
        bank_account_number: (form.get("bank_account_number") as string) || null,
        bank_ifsc: (form.get("bank_ifsc") as string) || null,
      })
      .eq("id", supplier.id);

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    let extra = "";
    try {
      extra = await correctOldBills(supabase, form, "supplier", supplier.id);
    } catch (err) {
      toast.error(`Supplier saved, but old bills were not corrected: ${getFriendlyErrorMessage(err)}`);
    }
    toast.success(`Supplier updated.${extra}`);
    router.push("/suppliers");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Edit Supplier</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" defaultValue={supplier.name} placeholder="Supplier Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="contact_person" defaultValue={supplier.contact_person ?? ""} placeholder="Contact Person" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" defaultValue={supplier.phone ?? ""} placeholder="Phone Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" type="email" defaultValue={supplier.email ?? ""} placeholder="Email" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="gst" defaultValue={supplier.gst ?? ""} placeholder="GST Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="pan" defaultValue={supplier.pan ?? ""} placeholder="PAN" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" defaultValue={supplier.address ?? ""} placeholder="Address" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <StateSelect defaultValue={supplier.state ?? ""} placeholder="State (needed for correct GST)" />
        
        <div className="grid grid-cols-2 gap-2">
          <input name="bank_account_name" defaultValue={supplier.bank_account_name ?? ""} placeholder="Bank Account Name" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="bank_account_number" defaultValue={supplier.bank_account_number ?? ""} placeholder="Account Number" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>
        <input name="bank_ifsc" defaultValue={supplier.bank_ifsc ?? ""} placeholder="IFSC Code" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <CorrectOldBills what="the name, address, state and GST number" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}