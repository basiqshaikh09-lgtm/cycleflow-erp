"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteSupplier } from "@/services/supplier.service";

export default function SupplierRowActions({
  supplierId,
  supplierName,
  canDelete,
}: {
  supplierId: string;
  supplierName: string;
  canDelete: boolean;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteSupplier(supplierId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`${supplierName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <Link href={`/suppliers/${supplierId}/edit`} className="text-slate-500 hover:text-black" title="Edit">
        <Pencil size={16} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={
            <button className="text-red-600 hover:text-red-800">
              <Trash2 size={16} />
            </button>
          }
          title="Delete this supplier?"
          description={`This will permanently delete "${supplierName}". This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}