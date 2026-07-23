"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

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
        bank_account_name: (form.get("bank_account_name") as string) || null,
        bank_account_number: (form.get("bank_account_number") as string) || null,
        bank_ifsc: (form.get("bank_ifsc") as string) || null,
      })
      .eq("id", supplier.id);

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Supplier updated.");
    router.push("/suppliers");
    router.refresh();
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Edit Supplier</h1>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" defaultValue={supplier.name} placeholder="Supplier Name" required className="w-full border rounded-lg p-3" />
        <input name="contact_person" defaultValue={supplier.contact_person ?? ""} placeholder="Contact Person" className="w-full border rounded-lg p-3" />
        <input name="phone" defaultValue={supplier.phone ?? ""} placeholder="Phone Number" className="w-full border rounded-lg p-3" />
        <input name="email" type="email" defaultValue={supplier.email ?? ""} placeholder="Email" className="w-full border rounded-lg p-3" />
        <input name="gst" defaultValue={supplier.gst ?? ""} placeholder="GST Number" className="w-full border rounded-lg p-3" />
        <input name="pan" defaultValue={supplier.pan ?? ""} placeholder="PAN" className="w-full border rounded-lg p-3" />
        <input name="address" defaultValue={supplier.address ?? ""} placeholder="Address" className="w-full border rounded-lg p-3" />

        <div className="grid grid-cols-2 gap-4">
          <input name="bank_account_name" defaultValue={supplier.bank_account_name ?? ""} placeholder="Bank Account Name" className="border rounded-lg p-3" />
          <input name="bank_account_number" defaultValue={supplier.bank_account_number ?? ""} placeholder="Account Number" className="border rounded-lg p-3" />
        </div>
        <input name="bank_ifsc" defaultValue={supplier.bank_ifsc ?? ""} placeholder="IFSC Code" className="w-full border rounded-lg p-3" />

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}