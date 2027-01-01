"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { updateLeadStatus } from "@/services/lead.service";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
const STATUSES = ["new", "contacted", "qualified", "converted", "lost"];

export default function LeadStatusSelect({
  leadId,
  currentStatus,
}: {
  leadId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [status, setStatus] = useState(currentStatus);
  const [loading, setLoading] = useState(false);

  async function handleChange(newStatus: string) {
    setStatus(newStatus);
    setLoading(true);
    try {
      await updateLeadStatus(supabase, leadId, newStatus);
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <select value={status} onChange={(e) => handleChange(e.target.value)} disabled={loading} className="border border-border bg-background text-foreground rounded-md p-1 text-[11px] capitalize">
      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}