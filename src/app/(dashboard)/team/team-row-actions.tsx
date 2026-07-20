"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";

export default function TeamRowActions({
  memberId,
  memberName,
}: {
  memberId: string;
  memberName: string;
}) {
  const router = useRouter();

  async function handleRemove() {
    const res = await fetch("/api/team/remove", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });

    const result = await res.json();

    if (!res.ok) {
      toast.error(result.error ?? "Failed to remove member.");
      return;
    }

    toast.success(`${memberName} removed.`);
    router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={
        <button className="text-red-600 hover:text-red-800">
          <Trash2 size={16} />
        </button>
      }
      title="Remove team member?"
      description={`${memberName} will lose access to this organization immediately.`}
      confirmLabel="Remove"
      onConfirm={handleRemove}
    />
  );
}