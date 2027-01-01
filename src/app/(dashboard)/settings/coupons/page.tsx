"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function CouponsPage() {
  const supabase = createClient();
  const [coupons, setCoupons] = useState<any[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadCoupons(org: string) {
    const { data } = await supabase.from("coupons").select("*").eq("organization_id", org).order("created_at", { ascending: false });
    setCoupons(data ?? []);
  }

  useEffect(() => {
    async function init() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);
      loadCoupons(id);
    }
    init();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!orgId) return;
    const form = new FormData(e.currentTarget);
    const value = Number(form.get("discount_value"));
    if (!(value > 0)) { toast.error("The discount must be more than 0."); return; }
    if (form.get("discount_type") === "percent" && value > 100) { toast.error("A percent discount can't be more than 100."); return; }
    setLoading(true);


    const { error } = await supabase.from("coupons").insert({
      organization_id: orgId,
      code: (form.get("code") as string).trim().toUpperCase(),
      discount_type: form.get("discount_type") as string,
      discount_value: value,
    });

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    toast.success("Coupon created.");
    (e.target as HTMLFormElement).reset();
    loadCoupons(orgId);
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Coupon Codes</h1>
        <p className="text-muted-foreground text-xs">Create discount codes to use at checkout</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 grid grid-cols-3 gap-2">
        <input name="code" placeholder="CODE10" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs uppercase" />
        <select name="discount_type" className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="flat">Flat (₹)</option>
          <option value="percent">Percent (%)</option>
        </select>
        <input name="discount_value" type="number" step="0.01" placeholder="Value" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="col-span-3 bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Adding..." : "Create Coupon"}
        </button>
      </form>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        {coupons.length === 0 ? (
          <p className="p-6 text-muted-foreground text-xs">No coupons yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr><th className="px-3 py-2 text-foreground font-medium">Code</th><th className="px-3 py-2 text-foreground font-medium">Type</th><th className="px-3 py-2 text-foreground font-medium">Value</th></tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="px-3 py-1.5 font-medium text-foreground">{c.code}</td>
                  <td className="px-3 py-1.5 capitalize text-muted-foreground">{c.discount_type}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{c.discount_type === "percent" ? `${c.discount_value}%` : `₹${c.discount_value}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}