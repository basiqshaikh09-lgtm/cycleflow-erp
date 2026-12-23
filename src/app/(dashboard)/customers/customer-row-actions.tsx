"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteCustomer } from "@/services/customer.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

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
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success(`${customerName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2.5">
      <Link prefetch={false} href={`/customers/${customerId}/edit`} className="text-muted-foreground hover:text-foreground" title="Edit">
        <Pencil size={14} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={14} /></button>}
          title="Delete this customer?"
          description={`This will permanently delete "${customerName}" and their history. This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}