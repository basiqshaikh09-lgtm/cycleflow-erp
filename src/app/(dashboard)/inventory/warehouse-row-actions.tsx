"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { createClient } from "@/lib/supabase/client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function WarehouseRowActions({
  warehouseId,
  warehouseName,
  isDefault,
  canDelete,
}: {
  warehouseId: string;
  warehouseName: string;
  isDefault: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();

  async function handleDelete() {
    const { error } = await supabase.from("warehouses").delete().eq("id", warehouseId);

    if (error) {
      if (error.code === "23503") {
        toast.error("This warehouse has stock history and can't be deleted. You can rename it instead.");
      } else {
        toast.error(getFriendlyErrorMessage(error));
      }
      return;
    }

    toast.success(`${warehouseName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2.5">
      <Link prefetch={false} href={`/inventory/warehouses/${warehouseId}/edit`} className="text-muted-foreground hover:text-foreground" title="Edit">
        <Pencil size={14} />
      </Link>
      {canDelete && !isDefault && (
        <ConfirmDialog
          trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={14} /></button>}
          title="Delete this warehouse?"
          description={`This will permanently delete "${warehouseName}". This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}