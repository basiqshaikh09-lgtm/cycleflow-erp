"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteCustomer } from "@/services/customer.service";

export default function CustomerRowActions({
  customerId,
  customerName,
  canDelete,
}: {
  customerId: string;
  customerName: string;
  canDelete: boolean;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteCustomer(customerId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`${customerName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <Link href={`/customers/${customerId}/edit`} className="text-slate-500 hover:text-black" title="Edit">
        <Pencil size={16} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={
            <button className="text-red-600 hover:text-red-800">
              <Trash2 size={16} />
            </button>
          }
          title="Delete this customer?"
          description={`This will permanently delete "${customerName}" and their history. This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}