"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteProduct } from "@/services/product.service";

export default function ProductRowActions({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteProduct(productId);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`${productName} deleted.`);
    router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={
        <button className="text-red-600 hover:text-red-800">
          <Trash2 size={16} />
        </button>
      }
      title="Delete this product?"
      description={`This will permanently delete "${productName}". This can't be undone.`}
      confirmLabel="Delete"
      onConfirm={handleDelete}
    />
  );
}