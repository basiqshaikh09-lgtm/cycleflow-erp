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
    if (!user) { toast.error("Please login first."); setLoading(false); return; }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) { toast.error("No organization found."); setLoading(false); return; }

    const { error } = await supabase.from("warehouses").insert({
      organization_id: org.id, name: form.get("name") as string, address: (form.get("address") as string) || undefined, is_default: false,
    });

    setLoading(false);
    if (error) { toast.error(error.message); return; }

    toast.success("Warehouse added.");
    router.push("/inventory");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Warehouse</h1>
        <p className="text-muted-foreground text-xs">Add another storage location or godown</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Warehouse Name (e.g. Back Store, Godown 2)" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" placeholder="Address (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Add Warehouse"}
        </button>
      </form>
    </div>
  );
}