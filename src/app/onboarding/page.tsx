"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [form, setForm] = useState({
    name: "",
    owner_name: "",
    email: "",
    phone: "",
    gst_number: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
  });

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      toast.error("Please login first.");
      return;
    }

    const { data: existingOrg } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (existingOrg) {
      router.push("/dashboard");
      router.refresh();
      return;
    }

    const { error } = await supabase
      .from("organizations")
      .insert({
        ...form,
        owner_id: user.id,
      });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Organization created!");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center items-center p-8">
      <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-3xl">

        <h1 className="text-3xl font-bold">
          Welcome to CycleStack 🚴
        </h1>

        <p className="text-gray-500 mt-2 mb-8">
          Create your organization.
        </p>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >

          <input
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Shop Name"
            className="w-full border rounded-lg p-3"
          />

          <input
            name="owner_name"
            value={form.owner_name}
            onChange={handleChange}
            placeholder="Owner Name"
            className="w-full border rounded-lg p-3"
          />

          <input
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="Business Email"
            className="w-full border rounded-lg p-3"
          />

          <input
            name="phone"
            value={form.phone}
            onChange={handleChange}
            placeholder="Phone Number"
            className="w-full border rounded-lg p-3"
          />

          <input
            name="gst_number"
            value={form.gst_number}
            onChange={handleChange}
            placeholder="GST Number (Optional)"
            className="w-full border rounded-lg p-3"
          />

          <input
            name="address"
            value={form.address}
            onChange={handleChange}
            placeholder="Address"
            className="w-full border rounded-lg p-3"
          />

          <div className="grid grid-cols-3 gap-4">

            <input
              name="city"
              value={form.city}
              onChange={handleChange}
              placeholder="City"
              className="border rounded-lg p-3"
            />

            <input
              name="state"
              value={form.state}
              onChange={handleChange}
              placeholder="State"
              className="border rounded-lg p-3"
            />

            <input
              name="pincode"
              value={form.pincode}
              onChange={handleChange}
              placeholder="Pincode"
              className="border rounded-lg p-3"
            />

          </div>

          <button
            type="submit"
            className="w-full bg-green-600 text-white rounded-lg p-3"
          >
            Create Organization
          </button>

        </form>

      </div>
    </div>
  );
}