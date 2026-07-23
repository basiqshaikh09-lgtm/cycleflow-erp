"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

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
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
      if (!org) return;
      setOrgId(org.id);
      loadCoupons(org.id);
    }
    init();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!orgId) return;
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase.from("coupons").insert({
      organization_id: orgId,
      code: (form.get("code") as string).toUpperCase(),
      discount_type: form.get("discount_type") as string,
      discount_value: Number(form.get("discount_value")),
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Coupon created.");
    (e.target as HTMLFormElement).reset();
    loadCoupons(orgId);
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Coupon Codes</h1>
        <p className="text-slate-500">Create discount codes to use at checkout.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-6 grid grid-cols-3 gap-3">
        <input name="code" placeholder="CODE10" required className="border rounded-lg p-3 uppercase" />
        <select name="discount_type" className="border rounded-lg p-3">
          <option value="flat">Flat (₹)</option>
          <option value="percent">Percent (%)</option>
        </select>
        <input name="discount_value" type="number" step="0.01" placeholder="Value" required className="border rounded-lg p-3" />
        <button type="submit" disabled={loading} className="col-span-3 bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Adding..." : "Create Coupon"}
        </button>
      </form>

      <div className="bg-white rounded-2xl border overflow-hidden">
        {coupons.length === 0 ? (
          <p className="p-8 text-slate-500">No coupons yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr><th className="p-3">Code</th><th className="p-3">Type</th><th className="p-3">Value</th></tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="p-3 font-medium">{c.code}</td>
                  <td className="p-3 capitalize">{c.discount_type}</td>
                  <td className="p-3">{c.discount_type === "percent" ? `${c.discount_value}%` : `₹${c.discount_value}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}