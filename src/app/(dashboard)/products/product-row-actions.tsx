"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2, Tag, Pencil } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import QuickAddStock from "@/components/quick-add-stock";
import { deleteProduct } from "@/services/product.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

export default function ProductRowActions({
  productId,
  productName,
  canDelete,
  canEdit,
  organizationId,
  onStockAdded,
}: {
  productId: string;
  productName: string;
  canDelete: boolean;
  canEdit: boolean;
  organizationId: string;
  onStockAdded?: (newStock: number) => void;
}) {
  const router = useRouter();

  async function handleDelete() {
    const { error } = await deleteProduct(productId);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success(`${productName} deleted.`);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2.5">
      <QuickAddStock organizationId={organizationId} productId={productId} productName={productName} onAdded={onStockAdded} />
      {canEdit && (
        <Link prefetch={false} href={`/products/${productId}/edit`} className="text-muted-foreground hover:text-foreground" title="Edit">
          <Pencil size={14} />
        </Link>
      )}
      <Link prefetch={false} href={`/products/${productId}/label`} className="text-muted-foreground hover:text-foreground" title="Print label">
        <Tag size={14} />
      </Link>
      {canDelete && (
        <ConfirmDialog
          trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={14} /></button>}
          title="Delete this product?"
          description={`This will permanently delete "${productName}". This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}