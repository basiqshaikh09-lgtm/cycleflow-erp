"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";

export default function TeamRowActions({
  organizationId,
  memberId,
  memberName,
}: {
  organizationId: string;
  memberId: string;
  memberName: string;
}) {
  const router = useRouter();

  async function handleRemove() {
    const res = await fetch("/api/team/remove", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId, memberId }),
    }).catch(() => null);
    if (!res) { toast.error("No internet. Please try again."); return; }
    const result = await res.json().catch(() => ({}));
    if (!res.ok) { toast.error(result.error ?? "Failed to remove member."); return; }
    toast.success(`${memberName} removed.`);
    router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={14} /></button>}
      title="Remove team member?"
      description={`${memberName} will lose access to this organization immediately.`}
      confirmLabel="Remove"
      onConfirm={handleRemove}
    />
  );
}