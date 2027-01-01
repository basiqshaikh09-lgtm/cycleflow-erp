"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getMyShop } from "@/lib/get-active-org-client";
import BrandingUpload from "./branding-upload";
import UpiCard from "./upi-card";
import StateSelect from "@/components/state-select";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function SettingsPage() {
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [upiId, setUpiId] = useState<string | null | undefined>(undefined); // undefined: the database update is not run yet
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "", owner_name: "", email: "", phone: "", gst_number: "",
    address: "", city: "", state: "", pincode: "", currency: "INR", timezone: "Asia/Kolkata",
    invoice_prefix: "INV", invoice_footer_text: "",
  });

  useEffect(() => {
    async function loadOrg() {
      const membership = await getMyShop(supabase);
      if (!membership) { setLoading(false); return; }
      const activeOrgId = membership.orgId;
      setOrgId(activeOrgId);

      setIsAdmin(membership.role === "owner" || membership.role === "admin");
      setIsOwner(membership.role === "owner");

      const { data: org } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", activeOrgId)
        .maybeSingle();

      if (org) {
        setLastBackup(org.last_backup_at ?? null);
        setLogoUrl(org.logo_url ?? null);
        setUpiId(org.upi_id);
        setForm({
          name: org.name ?? "", owner_name: org.owner_name ?? "", email: org.email ?? "",
          phone: org.phone ?? "", gst_number: org.gst_number ?? "", address: org.address ?? "",
          city: org.city ?? "", state: org.state ?? "", pincode: org.pincode ?? "",
          currency: org.currency ?? "INR", timezone: org.timezone ?? "Asia/Kolkata",
          invoice_prefix: (org.invoice_prefix ?? "INV").slice(0, 3), invoice_footer_text: org.invoice_footer_text ?? "",
        });
      }
      setLoading(false);
    }
    loadOrg();
  }, []);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!orgId || saving) return;
    if (!form.name.trim()) { toast.error("The shop name can't be empty. It is printed on every bill."); return; }
    try {
      new Intl.DateTimeFormat("en-IN", { timeZone: form.timezone }); // a wrong name here would stop the reports
    } catch {
      toast.error('Write the timezone as "Asia/Kolkata".');
      return;
    }
    setSaving(true);

    const prefix = form.invoice_prefix.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 3) || "INV";
    const { error } = await supabase
      .from("organizations")
      .update({ ...form, invoice_prefix: prefix })
      .eq("id", orgId);

    setSaving(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }
    setForm((prev) => ({ ...prev, invoice_prefix: prefix }));
    toast.success("Settings saved.");
  }

  if (loading) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!isAdmin) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners and admins can access organization settings.</p>
      </div>
    );
  }

  const daysSinceBackup = lastBackup ? Math.floor((Date.now() - new Date(lastBackup).getTime()) / 86400000) : null;
  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground text-xs">Manage your organization details</p>
      </div>

      {orgId && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-2">
          <h2 className="font-semibold text-sm text-foreground">Branding</h2>
          <BrandingUpload orgId={orgId} currentLogoUrl={logoUrl} onUpdated={setLogoUrl} />
        </div>
      )}

      {orgId && upiId !== undefined && <UpiCard orgId={orgId} shopName={form.name} current={upiId} isOwner={isOwner} />}

      <div className="bg-card border border-border rounded-lg p-5 space-y-2">
        <h2 className="font-semibold text-sm text-foreground">Data Backup</h2>
        {lastBackup ? (
          <p className={`text-xs ${daysSinceBackup !== null && daysSinceBackup > 3 ? "text-amber-600" : "text-muted-foreground"}`}>
            Last backup: {new Date(lastBackup).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ({daysSinceBackup} day{daysSinceBackup === 1 ? "" : "s"} ago)
          </p>
        ) : (
          <p className="text-xs text-amber-600">You've never downloaded a backup.</p>
        )}
        <Link prefetch={false} href="/settings/backup" className="inline-block bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium mt-1">
          Go to Backup Page
        </Link>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-2">
        <h2 className="font-semibold text-sm text-foreground">Opening Balances</h2>
        <p className="text-xs text-muted-foreground">Shop was already running? Enter your starting cash, bank, stock value and old dues.</p>
        <Link prefetch={false} href="/settings/opening-balances" className="inline-block bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium mt-1">
          Set Opening Balances
        </Link>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-2">
        <h2 className="font-semibold text-sm text-foreground">Coupon Codes</h2>
        <Link prefetch={false} href="/settings/coupons" className="inline-block bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium mt-1">
          Manage Coupons
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" value={form.name} onChange={handleChange} placeholder="Shop Name" className={input} />
        <input name="owner_name" value={form.owner_name} onChange={handleChange} placeholder="Owner Name" className={input} />
        <input name="email" value={form.email} onChange={handleChange} placeholder="Business Email" className={input} />
        <input name="phone" value={form.phone} onChange={handleChange} placeholder="Phone Number" className={input} />
        <input name="gst_number" value={form.gst_number} onChange={handleChange} placeholder="GST Number" className={input} />
        <input name="address" value={form.address} onChange={handleChange} placeholder="Address" className={input} />
        <div className="grid grid-cols-3 gap-2">
          <input name="city" value={form.city} onChange={handleChange} placeholder="City" className={input} />
          <StateSelect value={form.state} onChange={handleChange} placeholder="State" className={input} />
          <input name="pincode" value={form.pincode} onChange={handleChange} placeholder="Pincode" className={input} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input name="currency" value={form.currency} onChange={handleChange} placeholder="Currency" className={input} />
          <input name="timezone" value={form.timezone} onChange={handleChange} placeholder="Timezone" className={input} />
        </div>

        <div className="border-t border-border pt-3">
          <label className="text-xs font-medium block mb-1 text-foreground">Invoice Number Prefix</label>
          <input name="invoice_prefix" value={form.invoice_prefix} onChange={handleChange} placeholder="INV" maxLength={3} className={input} />
          <p className="text-[11px] text-muted-foreground mt-1">Up to 3 letters. Invoice numbers look like INV-202612-00001. The government GST portal allows 16 characters in total, so longer prefixes would be rejected.</p>
        </div>

        <div>
          <label className="text-xs font-medium block mb-1 text-foreground">Invoice Footer / Terms (shown on every bill)</label>
          <textarea name="invoice_footer_text" value={form.invoice_footer_text} onChange={handleChange} placeholder="e.g. Goods once sold will not be taken back." rows={2} className={input} />
        </div>

        <button type="submit" disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
