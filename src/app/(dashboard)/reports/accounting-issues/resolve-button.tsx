"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function ResolveButton({ issueId }: { issueId: string }) {
  const router = useRouter();
  const supabase = createClient();

  async function handleResolve() {
    const { error } = await supabase.from("accounting_failures").update({ resolved: true }).eq("id", issueId);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Marked as resolved.");
    router.refresh();
  }

  return (
    <button onClick={handleResolve} className="text-xs text-brand whitespace-nowrap">
      Mark Resolved
    </button>
  );
}