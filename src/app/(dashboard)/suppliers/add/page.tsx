"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSupplier } from "@/services/supplier.service";

export default function AddSupplierPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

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

    const { error } = await createSupplier({
      organization_id: org.id,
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

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Supplier</h1>
        <p className="text-slate-500">Create a new supplier record.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" placeholder="Supplier / Company Name" required className="w-full border rounded-lg p-3" />
        <input name="contact_person" placeholder="Contact Person" className="w-full border rounded-lg p-3" />
        <input name="phone" placeholder="Phone Number" className="w-full border rounded-lg p-3" />
        <input name="email" type="email" placeholder="Email (optional)" className="w-full border rounded-lg p-3" />
        <input name="gst" placeholder="GST Number (optional)" className="w-full border rounded-lg p-3" />
        <input name="pan" placeholder="PAN (optional)" className="w-full border rounded-lg p-3" />
        <input name="address" placeholder="Address (optional)" className="w-full border rounded-lg p-3" />

        <div className="grid grid-cols-2 gap-4">
          <input name="bank_account_name" placeholder="Bank Account Name" className="border rounded-lg p-3" />
          <input name="bank_account_number" placeholder="Account Number" className="border rounded-lg p-3" />
        </div>
        <input name="bank_ifsc" placeholder="IFSC Code" className="w-full border rounded-lg p-3" />

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Saving..." : "Save Supplier"}
        </button>
      </form>
    </div>
  );
}