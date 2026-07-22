"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function AddWarehousePage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.from("warehouses").insert({
      organization_id: org.id,
      name: form.get("name") as string,
      address: (form.get("address") as string) || undefined,
      is_default: false,
    });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Warehouse added.");
    router.push("/inventory");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Warehouse</h1>
        <p className="text-slate-500">Add another storage location or godown.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" placeholder="Warehouse Name (e.g. Back Store, Godown 2)" required className="w-full border rounded-lg p-3" />
        <input name="address" placeholder="Address (optional)" className="w-full border rounded-lg p-3" />

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Add Warehouse"}
        </button>
      </form>
    </div>
  );
}