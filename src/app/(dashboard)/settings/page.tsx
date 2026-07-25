"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SettingsPage() {
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "", owner_name: "", email: "", phone: "", gst_number: "",
    address: "", city: "", state: "", pincode: "", currency: "INR", timezone: "Asia/Kolkata",
  });

  useEffect(() => {
    async function loadOrg() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: membership } = await supabase
        .from("org_members")
        .select("role, organizations(*)")
        .eq("user_id", user.id)
        .maybeSingle();

      if (membership) {
        setIsAdmin(membership.role === "owner" || membership.role === "admin");
        const org = membership.organizations as any;
        if (org) {
          setOrgId(org.id);
          setForm({
            name: org.name ?? "", owner_name: org.owner_name ?? "", email: org.email ?? "",
            phone: org.phone ?? "", gst_number: org.gst_number ?? "", address: org.address ?? "",
            city: org.city ?? "", state: org.state ?? "", pincode: org.pincode ?? "",
            currency: org.currency ?? "INR", timezone: org.timezone ?? "Asia/Kolkata",
          });
        }
      }
      setLoading(false);
    }
    loadOrg();
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!orgId) return;
    setSaving(true);
    await supabase.from("organizations").update(form).eq("id", orgId);
    setSaving(false);
  }

  if (loading) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!isAdmin) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners and admins can access organization settings.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground text-xs">Manage your organization details</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" value={form.name} onChange={handleChange} placeholder="Shop Name" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="owner_name" value={form.owner_name} onChange={handleChange} placeholder="Owner Name" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="email" value={form.email} onChange={handleChange} placeholder="Business Email" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="phone" value={form.phone} onChange={handleChange} placeholder="Phone Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="gst_number" value={form.gst_number} onChange={handleChange} placeholder="GST Number" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" value={form.address} onChange={handleChange} placeholder="Address" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <div className="grid grid-cols-3 gap-2">
          <input name="city" value={form.city} onChange={handleChange} placeholder="City" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="state" value={form.state} onChange={handleChange} placeholder="State" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="pincode" value={form.pincode} onChange={handleChange} placeholder="Pincode" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input name="currency" value={form.currency} onChange={handleChange} placeholder="Currency" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="timezone" value={form.timezone} onChange={handleChange} placeholder="Timezone" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>
        <button type="submit" disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}