"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface ParsedRow {
  name: string; sku: string; barcode?: string; category: string; brand?: string;
  purchase_price: string; selling_price: string; mrp?: string; stock?: string; min_stock?: string;
}

export default function ImportProductsPage() {
  const router = useRouter();
  const supabase = createClient();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    Papa.parse<ParsedRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => setRows(results.data),
      error: () => toast.error("Failed to parse CSV file."),
    });
  }

  async function handleImport() {
    if (rows.length === 0) { toast.error("No rows to import."); return; }
    setLoading(true);

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const validRows = rows.filter((r) => r.name && r.sku);
    if (validRows.length === 0) {
      toast.error("No valid rows found (name and sku are required).");
      setLoading(false);
      return;
    }

    const seenSkus = new Set<string>();
    const duplicateSkus = new Set<string>();
    for (const r of validRows) {
      if (seenSkus.has(r.sku)) duplicateSkus.add(r.sku);
      seenSkus.add(r.sku);
    }
    if (duplicateSkus.size > 0) {
      toast.error(`Duplicate SKUs in this file: ${Array.from(duplicateSkus).slice(0, 5).join(", ")}. Fix and re-upload.`);
      setLoading(false);
      return;
    }

    try {
      setProgress("Creating products...");

      const payload = validRows.map((r) => ({
        organization_id: orgId, name: r.name, sku: r.sku, barcode: r.barcode || null,
        category: r.category || "accessory", brand: r.brand || null,
        purchase_price: Number(r.purchase_price) || 0, selling_price: Number(r.selling_price) || 0,
        mrp: r.mrp ? Number(r.mrp) : null, stock: 0, min_stock: Number(r.min_stock) || 0,
      }));

      const { data: inserted, error } = await supabase.from("products").insert(payload).select("id, sku");
      if (error) throw error;

      const rowsWithStock = validRows.filter((r) => Number(r.stock) > 0);

      if (rowsWithStock.length > 0 && inserted) {
        setProgress(`Recording opening stock for ${rowsWithStock.length} product(s)...`);
        const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
        const idBySku = new Map(inserted.map((p) => [p.sku, p.id]));

        for (const r of rowsWithStock) {
          const productId = idBySku.get(r.sku);
          if (!productId) continue;
          await recordStockMovement(supabase, {
            organizationId: orgId,
            productId,
            warehouseId: warehouse.id,
            type: "opening",
            quantity: Number(r.stock),
            notes: "Opening stock from CSV import",
          });
        }
      }

      toast.success(`Imported ${inserted?.length ?? validRows.length} products.`);
      router.push("/products");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
      setProgress("");
    }
  }

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Import Products</h1>
        <p className="text-muted-foreground text-xs">Upload a CSV with columns: name, sku, barcode, category, brand, purchase_price, selling_price, mrp, stock, min_stock</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
               <button
          type="button"
          onClick={() => {
            const template = "name,sku,barcode,category,brand,purchase_price,selling_price,mrp,stock,min_stock\nSample Bike,SKU001,,cycle,Hero,8000,10500,11000,5,2";
            const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "cycleflow-products-template.csv";
            link.click();
            URL.revokeObjectURL(url);
          }}
          className="text-xs text-brand underline mb-2 block"
        >
          Download a blank CSV template
        </button>
         <input type="file" accept=".csv" onChange={handleFile} className="block w-full text-xs text-foreground" />

        {fileName && <p className="text-xs text-muted-foreground">{fileName} — {rows.length} rows found</p>}

        {rows.length > 0 && (
          <div className="overflow-x-auto border border-border rounded-md">
            <table className="w-full text-[11px]">
              <thead className="bg-muted text-left">
                <tr><th className="p-1.5 text-foreground">Name</th><th className="p-1.5 text-foreground">SKU</th><th className="p-1.5 text-foreground">Category</th><th className="p-1.5 text-foreground">Price</th></tr>
              </thead>
              <tbody>
                {rows.slice(0, 10).map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="p-1.5 text-muted-foreground">{r.name}</td>
                    <td className="p-1.5 text-muted-foreground">{r.sku}</td>
                    <td className="p-1.5 text-muted-foreground">{r.category}</td>
                    <td className="p-1.5 text-muted-foreground">{r.selling_price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 10 && <p className="p-1.5 text-[10px] text-muted-foreground">...and {rows.length - 10} more rows</p>}
          </div>
        )}

        <button onClick={handleImport} disabled={loading || rows.length === 0} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? (progress || "Importing...") : `Import ${rows.length} Products`}
        </button>
      </div>
    </div>
  );
}