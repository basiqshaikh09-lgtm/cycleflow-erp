"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import StateSelect from "@/components/state-select";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();
  const isAddingNew = searchParams.get("new") === "true";

  const [form, setForm] = useState({
    name: "", owner_name: "", email: "", phone: "", gst_number: "",
    address: "", city: "", state: "", pincode: "", currency: "INR", timezone: "Asia/Kolkata",
  });
  const [submitting, setSubmitting] = useState(false);
  const [statusText, setStatusText] = useState("");

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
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
    if (submitting) return;
    setSubmitting(true);

    try {
      setStatusText("Checking your account...");

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Please login first.");
        setSubmitting(false);
        return;
      }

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

      setStatusText("Creating your shop...");

      const { data: newOrgId, error } = await supabase.rpc("create_organization_with_owner", {
        p_name: form.name,
        p_owner_name: form.owner_name,
        p_email: form.email,
        p_phone: form.phone,
        p_gst_number: form.gst_number || null,
        p_address: form.address,
        p_city: form.city,
        p_state: form.state,
        p_pincode: form.pincode,
        p_currency: form.currency,
        p_timezone: form.timezone,
      });

      if (error || !newOrgId) {
        toast.error(getFriendlyErrorMessage(error));
        setSubmitting(false);
        setStatusText("");
        return;
      }

      if (isAddingNew) {
        setStatusText("Switching to your new shop...");
        const switchRes = await fetch("/api/org/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationId: newOrgId }),
        });

        if (!switchRes.ok) {
          toast.error("Shop created — use the shop switcher in the sidebar to open it.");
        }
      }

      toast.success(isAddingNew ? "New shop created!" : "Organization created!");
      router.push(isAddingNew ? "/dashboard" : "/getting-started");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setSubmitting(false);
      setStatusText("");
    }
  }

  return (
    <div className="min-h-screen bg-muted dark:bg-background flex justify-center items-center p-6">
      <div className="bg-card rounded-xl shadow-lg p-6 w-full max-w-2xl">
        <h1 className="text-2xl font-bold">{isAddingNew ? "Add Another Shop 🚴" : "Welcome to CycleFlow 🚴"}</h1>
        <p className="text-muted-foreground mt-1 mb-6 text-sm">
          {isAddingNew ? "Set up this new organization's details." : "Create your organization."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input name="name" required value={form.name} onChange={handleChange} onKeyDown={focusNextField} placeholder="Shop Name" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <input name="owner_name" required value={form.owner_name} onChange={handleChange} onKeyDown={focusNextField} placeholder="Owner Name" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <input name="email" value={form.email} onChange={handleChange} onKeyDown={focusNextField} placeholder="Business Email" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <input name="phone" required value={form.phone} onChange={handleChange} onKeyDown={focusNextField} placeholder="Phone Number" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <input name="gst_number" value={form.gst_number} onChange={handleChange} onKeyDown={focusNextField} placeholder="GST Number (Optional)" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <input name="address" value={form.address} onChange={handleChange} onKeyDown={focusNextField} placeholder="Address" disabled={submitting} className="w-full border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          <div className="grid grid-cols-3 gap-2">
            <input name="city" value={form.city} onChange={handleChange} onKeyDown={focusNextField} placeholder="City" disabled={submitting} className="border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
            <StateSelect value={form.state} onChange={handleChange} placeholder="State" disabled={submitting} className="border rounded-lg p-2.5 text-sm bg-card text-foreground disabled:bg-muted min-w-0" />
            <input name="pincode" value={form.pincode} onChange={handleChange} onKeyDown={focusNextField} placeholder="Pincode" disabled={submitting} className="border rounded-lg p-2.5 text-sm bg-background text-foreground disabled:bg-muted" />
          </div>
          <button type="submit" disabled={submitting} className="w-full bg-primary text-primary-foreground rounded-lg p-2.5 text-sm font-medium disabled:opacity-70 flex items-center justify-center gap-2">
            {submitting && (
              <span className="inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            )}
            {submitting ? statusText : (isAddingNew ? "Create Shop" : "Create Organization")}
          </button>
          {isAddingNew && !submitting && (
            <button type="button" onClick={() => router.push("/dashboard")} className="w-full text-center text-xs text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          )}
        </form>
      </div>
    </div>
  );
}