"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB is plenty for a logo on a bill
const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export default function BrandingUpload({
  orgId,
  currentLogoUrl,
  onUpdated,
}: {
  orgId: string;
  currentLogoUrl: string | null;
  onUpdated: (url: string) => void;
}) {
  const supabase = createClient();
  const [uploading, setUploading] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ""; // lets the same file be picked again after an error
    if (!file) return;

    const ext = ALLOWED[file.type];
    if (!ext) {
      toast.error("Please choose a PNG, JPG or WEBP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("That image is larger than 2 MB. Please choose a smaller one.");
      return;
    }

    setUploading(true);
    // A simple file name of our own: the original name can contain spaces or special
    // characters (Mac screenshots do) that storage refuses.
    const path = `${orgId}/logo-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("shop-logos")
      .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });

    if (uploadError) {
      console.error("Logo upload failed:", uploadError);
      const msg = uploadError.message || "";
      toast.error(
        /bucket not found/i.test(msg)
          ? "Logo storage is not set up yet (the shop-logos bucket is missing). Please tell support."
          : /row-level security|unauthorized|not allowed|permission/i.test(msg)
            ? "You don't have permission to upload the logo. Only the owner or an admin can."
            : `Upload failed: ${msg}`
      );
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("shop-logos").getPublicUrl(path);
    const { error: updateError } = await supabase.from("organizations").update({ logo_url: data.publicUrl }).eq("id", orgId);

    setUploading(false);

    if (updateError) {
      console.error("Saving logo address failed:", updateError);
      toast.error("The logo was uploaded but could not be saved to your shop. Only the owner or an admin can change it.");
      return;
    }

    toast.success("Logo updated. It will show on your bills.");
    onUpdated(data.publicUrl);
  }

  return (
    <div className="space-y-2">
      {currentLogoUrl && (
        <img src={currentLogoUrl} alt="Shop logo" className="h-16 object-contain border border-border rounded-md p-1 bg-white" />
      )}
      <label className="block border border-dashed border-border rounded-md p-3 text-center text-xs text-muted-foreground cursor-pointer hover:text-foreground">
        {uploading ? "Uploading..." : currentLogoUrl ? "Change logo" : "Upload shop logo"}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} disabled={uploading} className="hidden" />
      </label>
      <p className="text-[10px] text-muted-foreground">PNG, JPG or WEBP, up to 2 MB. A wide logo on a white or clear background prints best.</p>
    </div>
  );
}
