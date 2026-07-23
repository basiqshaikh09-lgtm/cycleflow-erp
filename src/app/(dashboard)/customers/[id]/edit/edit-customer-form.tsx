"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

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
        gst: (form.get("gst") as string) || null,
        credit_limit: form.get("credit_limit") ? Number(form.get("credit_limit")) : 0,
        pricing_tier: form.get("pricing_tier") as string,
        notes: (form.get("notes") as string) || null,
      })
      .eq("id", customer.id);

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Customer updated.");
    router.push("/customers");
    router.refresh();
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Edit Customer</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" defaultValue={customer.name} placeholder="Customer Name" required className="w-full border rounded-lg p-3" />
        <input name="phone" defaultValue={customer.phone ?? ""} placeholder="Phone Number" className="w-full border rounded-lg p-3" />
        <input name="email" type="email" defaultValue={customer.email ?? ""} placeholder="Email" className="w-full border rounded-lg p-3" />
        <input name="address" defaultValue={customer.address ?? ""} placeholder="Address" className="w-full border rounded-lg p-3" />
        <input name="gst" defaultValue={customer.gst ?? ""} placeholder="GST Number" className="w-full border rounded-lg p-3" />
        <input name="credit_limit" type="number" step="0.01" defaultValue={customer.credit_limit} placeholder="Credit Limit" className="w-full border rounded-lg p-3" />

        <select name="pricing_tier" defaultValue={customer.pricing_tier ?? "retail"} className="w-full border rounded-lg p-3">
          <option value="retail">Retail</option>
          <option value="dealer">Dealer</option>
        </select>

        <textarea name="notes" defaultValue={customer.notes ?? ""} placeholder="Notes" className="w-full border rounded-lg p-3" />

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}