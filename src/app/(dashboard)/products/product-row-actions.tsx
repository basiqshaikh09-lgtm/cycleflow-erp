"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Tag, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { deleteProduct } from "@/services/product.service";

export default function ProductRowActions({
  productId,
  productName,
  canDelete,
}: {
  productId: string;
  productName: string;
  canDelete: boolean;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteProduct(productId);
    if (error) { toast.error(error.message); return; }
    toast.success(`${productName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3">
      <Link href={`/products/${productId}/edit`} className="text-slate-500 hover:text-black" title="Edit">
        <Pencil size={16} />
      </Link>
      <Link href={`/products/${productId}/label`} className="text-slate-500 hover:text-black" title="Print label">
        <Tag size={16} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={16} /></button>}
          title="Delete this product?"
          description={`This will permanently delete "${productName}". This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}