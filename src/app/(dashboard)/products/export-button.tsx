"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";

// A name typed as "=..." or "@..." must stay text when the file is opened in Excel
function csvCell(value: unknown): string {
  let text = (value ?? "").toString();
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function ExportButton({ organizationId }: { organizationId: string }) {
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    if (loading) return;
    setLoading(true);
    try {
      const supabase = createClient();
      // the whole catalogue, not only the 20 products on the screen
      const products = await fetchAll<any>((from, to) => supabase.from("products").select("*").eq("organization_id", organizationId).order("name").order("id").range(from, to));
      download(products);
      toast.success(`${products.length} products exported.`);
    } catch {
      toast.error("Could not read all products. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function download(products: any[]) {
    const headers = ["name", "sku", "barcode", "category", "brand", "hsn", "purchase_price", "selling_price", "mrp", "stock", "min_stock", "gst_rate"];
    const rows = products.map((p) => headers.map((h) => csvCell(p[h])).join(","));
    const csv = "\ufeff" + [headers.join(","), ...rows].join("\n"); // the first mark lets Excel read Indian languages
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `products-export-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button onClick={handleExport} disabled={loading} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">
      {loading ? "Exporting..." : "Export CSV"}
    </button>
  );
}