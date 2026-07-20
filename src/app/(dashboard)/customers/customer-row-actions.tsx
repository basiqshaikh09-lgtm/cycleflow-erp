"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteCustomer } from "@/services/customer.service";

export default function CustomerRowActions({
  customerId,
  customerName,
}: {
  customerId: string;
  customerName: string;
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
  );
}