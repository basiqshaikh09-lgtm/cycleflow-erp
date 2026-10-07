"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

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
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const path = `${orgId}/${Date.now()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from("shop-logos").upload(path, file, { upsert: true });

    if (uploadError) {
      toast.error(uploadError.message);
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("shop-logos").getPublicUrl(path);
    const { error: updateError } = await supabase.from("organizations").update({ logo_url: data.publicUrl }).eq("id", orgId);

    setUploading(false);

    if (updateError) {
      toast.error(updateError.message);
      return;
    }

    toast.success("Logo updated.");
    onUpdated(data.publicUrl);
  }

  return (
    <div className="space-y-2">
      {currentLogoUrl && (
        <img src={currentLogoUrl} alt="Shop logo" className="h-16 object-contain border border-border rounded-md p-1 bg-white" />
      )}
      <label className="block border border-dashed border-border rounded-md p-3 text-center text-xs text-muted-foreground cursor-pointer hover:text-foreground">
        {uploading ? "Uploading..." : currentLogoUrl ? "Change logo" : "Upload shop logo"}
        <input type="file" accept="image/*" onChange={handleFile} disabled={uploading} className="hidden" />
      </label>
    </div>
  );
}