"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

export default function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();
  const isAddingNew = searchParams.get("new") === "true";

  const [form, setForm] = useState({
    name: "", owner_name: "", email: "", phone: "", gst_number: "",
    address: "", city: "", state: "", pincode: "", currency: "INR", timezone: "Asia/Kolkata",
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function focusNextField(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const formEl = e.currentTarget.form;
    if (!formEl) return;
    const fields = Array.from(formEl.querySelectorAll<HTMLElement>("input"));
    const index = fields.indexOf(e.currentTarget);
    const next = fields[index + 1];
    if (next) {
      next.focus();
    } else {
      formEl.requestSubmit();
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Please login first."); return; }

    if (!isAddingNew) {
      const { data: existingMemberships } = await supabase
        .from("org_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .limit(1);

      if (existingMemberships && existingMemberships.length > 0) {
        router.push("/dashboard");
        router.refresh();
        return;
      }
    }

    const { data: newOrg, error } = await supabase.from("organizations").insert({ ...form, owner_id: user.id }).select().single();
    if (error || !newOrg) { toast.error(error?.message ?? "Failed to create organization."); return; }

    const { error: memberError } = await supabase.from("org_members").insert({ organization_id: newOrg.id, user_id: user.id, role: "owner" });
    if (memberError) { toast.error(memberError.message); return; }

    await fetch("/api/org/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: newOrg.id }),
    });

    toast.success(isAddingNew ? "New shop created!" : "Organization created!");
    router.push(isAddingNew ? "/dashboard" : "/getting-started");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center items-center p-6">
      <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-2xl">
        <h1 className="text-2xl font-bold">{isAddingNew ? "Add Another Shop 🚴" : "Welcome to CycleFlow 🚴"}</h1>
        <p className="text-slate-500 mt-1 mb-6 text-sm">
          {isAddingNew ? "Set up this new organization's details." : "Create your organization."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input name="name" value={form.name} onChange={handleChange} onKeyDown={focusNextField} placeholder="Shop Name" className="w-full border rounded-lg p-2.5 text-sm" />
          <input name="owner_name" value={form.owner_name} onChange={handleChange} onKeyDown={focusNextField} placeholder="Owner Name" className="w-full border rounded-lg p-2.5 text-sm" />
          <input name="email" value={form.email} onChange={handleChange} onKeyDown={focusNextField} placeholder="Business Email" className="w-full border rounded-lg p-2.5 text-sm" />
          <input name="phone" value={form.phone} onChange={handleChange} onKeyDown={focusNextField} placeholder="Phone Number" className="w-full border rounded-lg p-2.5 text-sm" />
          <input name="gst_number" value={form.gst_number} onChange={handleChange} onKeyDown={focusNextField} placeholder="GST Number (Optional)" className="w-full border rounded-lg p-2.5 text-sm" />
          <input name="address" value={form.address} onChange={handleChange} onKeyDown={focusNextField} placeholder="Address" className="w-full border rounded-lg p-2.5 text-sm" />
          <div className="grid grid-cols-3 gap-2">
            <input name="city" value={form.city} onChange={handleChange} onKeyDown={focusNextField} placeholder="City" className="border rounded-lg p-2.5 text-sm" />
            <input name="state" value={form.state} onChange={handleChange} onKeyDown={focusNextField} placeholder="State" className="border rounded-lg p-2.5 text-sm" />
            <input name="pincode" value={form.pincode} onChange={handleChange} onKeyDown={focusNextField} placeholder="Pincode" className="border rounded-lg p-2.5 text-sm" />
          </div>
          <button type="submit" className="w-full bg-slate-900 text-white rounded-lg p-2.5 text-sm font-medium">
            {isAddingNew ? "Create Shop" : "Create Organization"}
          </button>
          {isAddingNew && (
            <button type="button" onClick={() => router.push("/dashboard")} className="w-full text-center text-xs text-slate-500 hover:text-slate-900">
              Cancel
            </button>
          )}
        </form>
      </div>
    </div>
  );
}