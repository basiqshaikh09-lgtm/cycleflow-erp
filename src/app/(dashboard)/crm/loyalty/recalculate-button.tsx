"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { recalculateCustomerTiers } from "@/services/loyalty.service";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function RecalculateButton({ orgId }: { orgId: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      await recalculateCustomerTiers(supabase, orgId);
      toast.success("Membership tiers recalculated.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <button onClick={handleClick} disabled={loading} className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-foreground">
      {loading ? "Recalculating..." : "Recalculate Tiers"}
    </button>
  );
}