"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function EditWarehouseForm({ warehouse }: { warehouse: any }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("warehouses")
      .update({
        name: form.get("name") as string,
        address: (form.get("address") as string) || null,
      })
      .eq("id", warehouse.id);

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    toast.success("Warehouse updated.");
    router.push("/inventory");
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Edit Warehouse</h1>
        {warehouse.is_default && (
          <p className="text-muted-foreground text-xs">This is your default warehouse — it can be renamed but not deleted.</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" defaultValue={warehouse.name} placeholder="Warehouse Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="address" defaultValue={warehouse.address ?? ""} placeholder="Address (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}