"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

const TARGET_FIELDS = [
  { key: "name", label: "Product Name", required: true },
  { key: "sku", label: "SKU", required: true },
  { key: "barcode", label: "Barcode", required: false },
  { key: "category", label: "Category", required: false },
  { key: "brand", label: "Brand", required: false },
  { key: "hsn", label: "HSN Code", required: false },
  { key: "purchase_price", label: "Purchase Price (before GST)", required: false },
  { key: "selling_price", label: "Selling Price (incl. GST)", required: false },
  { key: "mrp", label: "MRP", required: false },
  { key: "stock", label: "Opening Stock", required: false },
  { key: "min_stock", label: "Minimum Stock", required: false },
  { key: "gst_rate", label: "GST Rate", required: false },
] as const;

const FIELD_ALIASES: Record<string, string[]> = {
  name: ["name", "product name", "item name", "item", "product"],
  sku: ["sku", "item code", "code", "product code"],
  barcode: ["barcode", "bar code", "ean"],
  category: ["category", "type"],
  brand: ["brand", "make"],
  hsn: ["hsn", "hsn code", "hsn/sac"],
  purchase_price: ["purchase price", "cost", "cost price", "purchase rate", "buy price"],
  selling_price: ["selling price", "sale price", "price", "rate"],
  mrp: ["mrp", "max retail price"],
  stock: ["stock", "opening stock", "qty", "quantity"],
  min_stock: ["min stock", "minimum stock", "reorder level"],
  gst_rate: ["gst", "gst rate", "tax", "tax rate", "gst%"],
};

const VALID_GST_RATES = [0, 5, 18, 40];

interface ValidatedRow {
  index: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  hsn: string;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  stock: number;
  min_stock: number;
  gst_rate: number;
  autoPriced: boolean;
  errors: string[];
}

function guessMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const field of TARGET_FIELDS) {
    const aliases = FIELD_ALIASES[field.key] ?? [field.key];
    const exact = headers.find((h) => aliases.includes(h.toLowerCase().trim()));
    const partial = headers.find((h) => aliases.some((a) => h.toLowerCase().trim().includes(a)));
    const match = exact ?? partial;
    if (match) mapping[field.key] = match;
  }
  return mapping;
}

export default function ImportProductsPage() {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState<"upload" | "map" | "preview">("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [markupPercent, setMarkupPercent] = useState("30");
  const [validatedRows, setValidatedRows] = useState<ValidatedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [existingSkus, setExistingSkus] = useState<Set<string>>(new Set());

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const detectedHeaders = results.meta.fields ?? [];
        setHeaders(detectedHeaders);
        setRawRows(results.data);
        setMapping(guessMapping(detectedHeaders));
        setStep("map");
      },
      error: () => toast.error("Failed to parse CSV file."),
    });
  }

  function downloadTemplate() {
    const template = "name,sku,barcode,category,brand,purchase_price,selling_price,mrp,stock,min_stock,gst_rate\nSample Bike,SKU001,,cycle,Hero,8000,11000,12000,5,2,18";
    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cycleflow-products-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function validateRow(row: Omit<ValidatedRow, "errors">, existing: Set<string>, seenInFile: Set<string>): ValidatedRow {
    const errors: string[] = [];
    if (!row.name) errors.push("Missing name");
    if (!row.sku) errors.push("Missing SKU");
    if (isNaN(row.purchase_price)) errors.push("Invalid purchase price");
    if (isNaN(row.selling_price)) errors.push("Invalid selling price");
    if (row.sku && seenInFile.has(row.sku.toLowerCase())) errors.push("Duplicate SKU in file");
    if (row.sku && existing.has(row.sku.toLowerCase())) errors.push("SKU already exists in your catalog");
    return { ...row, errors };
  }

  async function confirmMapping() {
    if (!mapping.name || !mapping.sku) {
      toast.error("Map both Product Name and SKU before continuing. These are required.");
      return;
    }

    setLoading(true);
    setProgress("Checking your existing catalog...");

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    let existing: Set<string>;
    try {
      const existingProducts = await fetchAll<{ id: string; sku: string | null }>((from, to) => supabase.from("products").select("id, sku").eq("organization_id", orgId).order("id").range(from, to));
      existing = new Set(existingProducts.map((p) => (p.sku ?? "").toLowerCase().trim()));
    } catch {
      toast.error("Could not check your existing products. Please try again.");
      setProgress("");
      setLoading(false);
      return;
    }
    setExistingSkus(existing);

    const markup = Number(markupPercent) || 0;
    const seenInFile = new Set<string>();

    const validated: ValidatedRow[] = rawRows.map((row, index) => {
      const name = mapping.name ? (row[mapping.name] ?? "").trim() : "";
      const sku = mapping.sku ? (row[mapping.sku] ?? "").trim() : "";
      const purchase_price = mapping.purchase_price ? Number(row[mapping.purchase_price]) || 0 : 0;

      // an empty GST cell means "not given" (18%), not 0%
      const gstCell = mapping.gst_rate ? (row[mapping.gst_rate] ?? "").toString().replace("%", "").trim() : "";
      let gst_rate = gstCell === "" ? 18 : Number(gstCell);
      if (isNaN(gst_rate) || !VALID_GST_RATES.includes(gst_rate)) gst_rate = 18;

      // Selling prices include GST. A missing price is cost + markup, then GST on top.
      let selling_price = mapping.selling_price ? Number(row[mapping.selling_price]) : NaN;
      let autoPriced = false;
      if (!mapping.selling_price || isNaN(selling_price) || selling_price === 0) {
        selling_price = Math.round(purchase_price * (1 + markup / 100) * (1 + gst_rate / 100));
        autoPriced = true;
      }

      const mrpRaw = mapping.mrp ? row[mapping.mrp] : "";
      const mrp = mrpRaw ? Number(mrpRaw) : null;

      if (sku) seenInFile.add(sku.toLowerCase());

      return validateRow({
        index, name, sku,
        barcode: mapping.barcode ? (row[mapping.barcode] ?? "").trim() : "",
        category: mapping.category ? (row[mapping.category] ?? "").trim().toLowerCase() || "accessory" : "accessory",
        brand: mapping.brand ? (row[mapping.brand] ?? "").trim() : "",
        hsn: mapping.hsn ? (row[mapping.hsn] ?? "").trim() : "",
        purchase_price, selling_price, mrp: mrp && !isNaN(mrp) ? mrp : null,
        stock: mapping.stock ? Number(row[mapping.stock]) || 0 : 0,
        min_stock: mapping.min_stock ? Number(row[mapping.min_stock]) || 0 : 0,
        gst_rate, autoPriced,
      }, existing, new Set([...seenInFile].filter((s) => s !== sku.toLowerCase())));
    });

    setValidatedRows(validated);
    setLoading(false);
    setProgress("");
    setStep("preview");
  }

  function updateRow(index: number, changes: Partial<ValidatedRow>) {
    setValidatedRows((prev) => {
      const updated = prev.map((r) => (r.index === index ? { ...r, ...changes } : r));
      const seenInFile = new Set<string>();
      return updated.map((r) => {
        const revalidated = validateRow({ ...r }, existingSkus, seenInFile);
        if (r.sku) seenInFile.add(r.sku.toLowerCase());
        return revalidated;
      });
    });
  }

  const importableRows = validatedRows.filter((r) => r.errors.length === 0);

  async function handleImport() {
    if (loading) return;
    if (importableRows.length === 0) {
      toast.error("No valid rows to import.");
      return;
    }
    setLoading(true);
    setProgress("Creating products...");

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    try {
      const payload = importableRows.map((r) => ({
        organization_id: orgId, name: r.name, sku: r.sku, barcode: r.barcode || null,
        category: r.category, brand: r.brand || null, hsn: r.hsn || null,
        purchase_price: r.purchase_price, selling_price: r.selling_price, mrp: r.mrp,
        stock: 0, min_stock: r.min_stock, gst_rate: r.gst_rate, price_type: "inclusive",
      }));

      const { data: inserted, error } = await supabase.from("products").insert(payload).select("id, sku");
      if (error) throw error;

      const rowsWithStock = importableRows.filter((r) => r.stock > 0);
      if (rowsWithStock.length > 0 && inserted) {
        setProgress(`Recording opening stock for ${rowsWithStock.length} product(s)...`);
        const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
        const idBySku = new Map(inserted.map((p) => [p.sku, p.id]));
        for (const r of rowsWithStock) {
          const productId = idBySku.get(r.sku);
          if (!productId) continue;
          await recordStockMovement(supabase, {
            organizationId: orgId, productId, warehouseId: warehouse.id,
            type: "opening", quantity: r.stock, notes: "Opening stock from CSV import",
          });
        }
      }

      toast.success(`Imported ${inserted?.length ?? importableRows.length} products.`);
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
    <div className="max-w-4xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Import Products</h1>
        <p className="text-muted-foreground text-xs">Upload a CSV from any source. You'll map its columns and can fix values before importing. Selling prices are treated as GST-inclusive.</p>
      </div>

      {step === "upload" && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-3">
          <button type="button" onClick={downloadTemplate} className="text-xs text-brand underline block">
            Download a blank CSV template
          </button>
          <input type="file" accept=".csv" onChange={handleFile} className="block w-full text-xs text-foreground" />
        </div>
      )}

      {step === "map" && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-3">
          <p className="text-xs text-muted-foreground">{fileName}: {rawRows.length} rows found. Match each field to a column from your file.</p>
          <div className="space-y-2">
            {TARGET_FIELDS.map((field) => (
              <div key={field.key} className="flex items-center gap-3">
                <label className="w-40 text-xs text-foreground flex-shrink-0">
                  {field.label}{field.required && <span className="text-red-600"> *</span>}
                </label>
                <select
                  value={mapping[field.key] ?? ""}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="flex-1 min-w-0 border border-border bg-background text-foreground rounded-md p-1.5 text-xs"
                >
                  <option value="">— Not in file —</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-3">
            <label className="text-xs font-medium block mb-1 text-foreground">
              Default markup %: for any row with no selling price (like a raw supplier bill with only costs), the price is cost plus this markup, then GST on top.
            </label>
            <input type="number" value={markupPercent} onChange={(e) => setMarkupPercent(e.target.value)} className="w-24 border border-border bg-background text-foreground rounded-md p-1.5 text-xs" />
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => setStep("upload")} className="border border-border rounded-md px-3 py-2 text-xs font-medium text-foreground">Back</button>
            <button type="button" onClick={confirmMapping} disabled={loading} className="flex-1 bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
              {loading ? (progress || "Checking...") : "Preview Import"}
            </button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-3">
          <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="text-green-600 font-medium">{importableRows.length} ready to import</span>
            {validatedRows.length - importableRows.length > 0 && (
              <span className="text-red-600 font-medium">{validatedRows.length - importableRows.length} need fixing</span>
            )}
            <span className="text-muted-foreground">Click any Name, SKU, or Price cell below to edit it.</span>
          </div>

          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-muted text-left sticky top-0">
                  <tr>
                    <th className="p-2 text-foreground">Status</th>
                    <th className="p-2 text-foreground">Name</th>
                    <th className="p-2 text-foreground">SKU</th>
                    <th className="p-2 text-foreground">Selling Price (incl. GST)</th>
                    <th className="p-2 text-foreground">GST</th>
                    <th className="p-2 text-foreground">Issue</th>
                  </tr>
                </thead>
                <tbody>
                  {validatedRows.map((r) => (
                    <tr key={r.index} className={`border-t border-border ${r.errors.length > 0 ? "bg-red-50 dark:bg-red-950/20" : ""}`}>
                      <td className="p-2">
                        {r.errors.length === 0 ? <span className="text-green-600 font-medium">OK</span> : <span className="text-red-600 font-medium">Fix</span>}
                      </td>
                      <td className="p-2">
                        <input value={r.name} onChange={(e) => updateRow(r.index, { name: e.target.value })} className="w-28 border border-border bg-background rounded p-1 text-[11px]" />
                      </td>
                      <td className="p-2">
                        <input value={r.sku} onChange={(e) => updateRow(r.index, { sku: e.target.value })} className="w-20 border border-border bg-background rounded p-1 text-[11px]" />
                      </td>
                      <td className="p-2">
                        <input type="number" value={r.selling_price} onChange={(e) => updateRow(r.index, { selling_price: Number(e.target.value), autoPriced: false })} className="w-20 border border-border bg-background rounded p-1 text-[11px]" />
                        {r.autoPriced && <div className="text-[9px] text-amber-600">auto-calculated</div>}
                      </td>
                      <td className="p-2 text-muted-foreground">{r.gst_rate}%</td>
                      <td className="p-2 text-red-600">{r.errors.join("; ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => setStep("map")} className="border border-border rounded-md px-3 py-2 text-xs font-medium text-foreground">Back to Mapping</button>
            <button type="button" onClick={handleImport} disabled={loading || importableRows.length === 0} className="flex-1 bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
              {loading ? (progress || "Importing...") : `Import ${importableRows.length} Products`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}