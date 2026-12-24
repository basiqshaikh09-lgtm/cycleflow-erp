"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Paperclip, Trash2, Eye } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ConfirmDialog from "@/components/confirm-dialog";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface Attachment {
  id: string;
  file_path: string;
  file_name: string;
  created_at: string;
}

const MAX_MB = 10;
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf",
};

export default function PurchaseAttachments({
  organizationId,
  purchaseInvoiceId,
  initialAttachments,
}: {
  organizationId: string;
  purchaseInvoiceId: string;
  initialAttachments: Attachment[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [attachments, setAttachments] = useState(initialAttachments);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        const ext = ALLOWED[file.type];
        if (!ext) { toast.error(`${file.name}: choose a photo (JPG, PNG, WEBP, HEIC) or a PDF.`); continue; }
        if (file.size > MAX_MB * 1024 * 1024) { toast.error(`${file.name} is over ${MAX_MB} MB.`); continue; }
        // the real name can hold characters storage refuses, so only the list keeps it
        const path = `${organizationId}/${purchaseInvoiceId}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage.from("purchase-bills").upload(path, file);
        if (uploadError) throw uploadError;

        const { data: newRow, error: insertError } = await supabase
          .from("purchase_invoice_attachments")
          .insert({
            organization_id: organizationId,
            purchase_invoice_id: purchaseInvoiceId,
            file_path: path,
            file_name: file.name,
          })
          .select()
          .single();

        if (insertError) throw insertError;
        setAttachments((prev) => [newRow, ...prev]);
        added += 1;
      }
      if (added > 0) toast.success("Bill attached.");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleView(filePath: string) {
    const { data, error } = await supabase.storage.from("purchase-bills").createSignedUrl(filePath, 300);
    if (error || !data) {
      toast.error("Couldn't open this file.");
      return;
    }
    window.open(data.signedUrl, "_blank");
  }

  async function handleDelete(attachmentId: string, filePath: string) {
    await supabase.storage.from("purchase-bills").remove([filePath]);
    const { error } = await supabase.from("purchase_invoice_attachments").delete().eq("id", attachmentId);
    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }
    setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
    toast.success("Attachment removed.");
  }

  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <h2 className="text-xs font-semibold mb-2 text-foreground flex items-center gap-1.5">
        <Paperclip size={12} /> Supplier's Bill (photos / PDF)
      </h2>

      <label className="block border border-dashed border-border rounded-md p-3 text-center text-xs text-muted-foreground cursor-pointer hover:text-foreground hover:border-foreground">
        {uploading ? "Uploading..." : "Click to upload a photo or PDF of the bill"}
        <input type="file" accept="image/*,.pdf" multiple onChange={handleFileChange} disabled={uploading} className="hidden" />
      </label>

      {attachments.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {attachments.map((a) => (
            <div key={a.id} className="flex items-center justify-between text-xs bg-muted rounded-md px-2.5 py-1.5">
              <span className="text-foreground truncate">{a.file_name}</span>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button onClick={() => handleView(a.file_path)} className="text-muted-foreground hover:text-foreground">
                  <Eye size={13} />
                </button>
                <ConfirmDialog
                  trigger={<button className="text-red-600 hover:text-red-800"><Trash2 size={13} /></button>}
                  title="Remove this attachment?"
                  description={`This will permanently remove "${a.file_name}".`}
                  confirmLabel="Remove"
                  onConfirm={() => handleDelete(a.id, a.file_path)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}