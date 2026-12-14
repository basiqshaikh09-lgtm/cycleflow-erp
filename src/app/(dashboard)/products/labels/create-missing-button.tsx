"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function CreateMissingButton({ organizationId, missing }: { organizationId: string; missing: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("assign_missing_product_barcodes", { p_organization_id: organizationId });
    setBusy(false);
    if (error) {
      setMessage(error.message.includes("not_authorized") ? "Only owners, admins and managers can create barcodes." : "Could not create barcodes. Please try again.");
      return;
    }
    setMessage(`Created ${Number(data ?? 0)} barcode(s).`);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground disabled:opacity-50"
      >
        {busy ? "Creating…" : `Create ${missing} missing barcode${missing === 1 ? "" : "s"}`}
      </button>
      {message && <span className="text-xs text-muted-foreground">{message}</span>}
    </div>
  );
}
