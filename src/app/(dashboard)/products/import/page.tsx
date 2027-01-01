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
import { GST_CHOICES, autoPrice, guessMapping, readGst, readNumber } from "@/lib/product-import";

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
  gst_rate: number | null; // null: not a rate of today, the person has to choose
  gst_written: string; // what the file says
  autoPriced: boolean;
  errors: string[];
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
    const template = "name,sku,barcode,category,brand,purchase_price,selling_price,mrp,stock,min_stock,gst_rate\nSample Bike,SKU001,,cycle,Hero,8000,11000,12000,5,2,5";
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
    if (!(row.purchase_price >= 0)) errors.push("Purchase price is not a number (correct it in the file)");
    if (!(row.selling_price >= 0)) errors.push("Invalid selling price");
    if (row.mrp !== null && !(row.mrp >= 0)) errors.push("MRP is not a number (correct it in the file)");
    if (!Number.isInteger(row.stock) || row.stock < 0) errors.push("Stock must be a whole number (correct it in the file)");
    if (!Number.isInteger(row.min_stock) || row.min_stock < 0) errors.push("Minimum stock must be a whole number (correct it in the file)");
    if (row.gst_rate === null) errors.push(row.gst_written ? `GST ${row.gst_written}% is not a rate today: choose the right one` : "Choose the GST rate");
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
      // "1,200" and "₹1,200" are 1200; a cell that is no number at all is shown as a mistake, never saved as 0
      const num = (field: string) => (mapping[field] ? readNumber(row[mapping[field]]) : null);
      const purchase_price = num("purchase_price") ?? 0;

      const gst = readGst(mapping.gst_rate ? row[mapping.gst_rate] : "");

      // Selling prices include GST. A missing price is cost + markup, then GST on top.
      let selling_price = num("selling_price") ?? 0;
      let autoPriced = false;
      if (selling_price === 0 && !isNaN(purchase_price)) {
        selling_price = gst.rate === null ? 0 : autoPrice(purchase_price, markup, gst.rate); // worked out again when the rate is chosen
        autoPriced = true;
      }

      const mrp = num("mrp");

      const checked = validateRow({
        index, name, sku,
        barcode: mapping.barcode ? (row[mapping.barcode] ?? "").trim() : "",
        category: mapping.category ? (row[mapping.category] ?? "").trim().toLowerCase() || "accessory" : "accessory",
        brand: mapping.brand ? (row[mapping.brand] ?? "").trim() : "",
        hsn: mapping.hsn ? (row[mapping.hsn] ?? "").trim() : "",
        purchase_price, selling_price, mrp: mrp || null,
        stock: num("stock") ?? 0,
        min_stock: num("min_stock") ?? 0,
        gst_rate: gst.rate, gst_written: gst.written, autoPriced,
      }, existing, seenInFile);
      if (sku) seenInFile.add(sku.toLowerCase()); // after the check, so the second one is the double
      return checked;
    });

    setValidatedRows(validated);
    setLoading(false);
    setProgress("");
    setStep("preview");
  }

  function change(which: (r: ValidatedRow) => boolean, how: (r: ValidatedRow) => ValidatedRow) {
    setValidatedRows((prev) => {
      const seenInFile = new Set<string>();
      return prev.map((r) => {
        const revalidated = validateRow(which(r) ? how(r) : { ...r }, existingSkus, seenInFile);
        if (revalidated.sku) seenInFile.add(revalidated.sku.toLowerCase());
        return revalidated;
      });
    });
  }

  function updateRow(index: number, changes: Partial<ValidatedRow>) {
    change((r) => r.index === index, (r) => ({ ...r, ...changes }));
  }

  // a price CycleFlow worked out itself depends on the GST rate
  const withGst = (rate: number) => (r: ValidatedRow): ValidatedRow => ({ ...r, gst_rate: rate, selling_price: r.autoPriced ? autoPrice(r.purchase_price, Number(markupPercent) || 0, rate) : r.selling_price });

  // rows without a usable rate, together by what the file says
  const noGst = new Map<string, number>();
  for (const r of validatedRows) if (r.gst_rate === null) noGst.set(r.gst_written, (noGst.get(r.gst_written) ?? 0) + 1);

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
      // In parts of 500: one answer never holds more than 1000 products, and the opening stock needs the answer.
      const idBySku = new Map<string, string>();
      for (let at = 0; at < importableRows.length; at += 500) {
        if (importableRows.length > 500) setProgress(`Creating products ${at + 1} to ${Math.min(at + 500, importableRows.length)} of ${importableRows.length}...`);
        const payload = importableRows.slice(at, at + 500).map((r) => ({
          organization_id: orgId, name: r.name, sku: r.sku, barcode: r.barcode || null,
          category: r.category, brand: r.brand || null, hsn: r.hsn || null,
          purchase_price: r.purchase_price, selling_price: r.selling_price, mrp: r.mrp,
          stock: 0, min_stock: r.min_stock, gst_rate: r.gst_rate, price_type: "inclusive",
        }));
        const { data: inserted, error } = await supabase.from("products").insert(payload).select("id, sku");
        if (error) {
          if (idBySku.size === 0) throw error;
          toast.error(`${idBySku.size} products were created, then it stopped: ${getFriendlyErrorMessage(error)} Import the same file again for the rest.`, { duration: 15000 });
          break;
        }
        for (const p of inserted ?? []) idBySku.set(p.sku, p.id);
      }

      const rowsWithStock = importableRows.filter((r) => r.stock > 0 && idBySku.has(r.sku));
      const noStock: string[] = [];
      if (rowsWithStock.length > 0) {
        const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
        for (const [n, r] of rowsWithStock.entries()) {
          if (n % 10 === 0) setProgress(`Recording opening stock ${n + 1} of ${rowsWithStock.length}...`);
          try {
            await recordStockMovement(supabase, {
              organizationId: orgId, productId: idBySku.get(r.sku)!, warehouseId: warehouse.id,
              type: "opening", quantity: r.stock, notes: "Opening stock from CSV import",
            });
          } catch {
            noStock.push(r.sku); // one failure never stops the others
          }
        }
      }

      if (noStock.length > 0) toast.error(`The stock of ${noStock.length} product(s) was not saved. Add it with the + button: ${noStock.slice(0, 10).join(", ")}${noStock.length > 10 ? "..." : ""}`, { duration: 20000 });
      toast.success(`Imported ${idBySku.size} products.`);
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
            <span className="text-muted-foreground">Click any Name, SKU, Price or GST cell below to change it.</span>
          </div>

          {noGst.size > 0 && (
            <div className="rounded-lg border border-amber-600/50 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2 text-xs text-foreground">
              <p className="font-semibold">Choose the GST rate</p>
              <p>Today&apos;s rates are 0%, 5%, 18% and 40%. CycleFlow doesn&apos;t guess: pick the rate for these products. If you are not sure, ask your CA.</p>
              {[...noGst].map(([written, count]) => (
                <div key={written || "empty"} className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1">{written ? `File says "${written}"` : "No GST in the file"}: {count} {count === 1 ? "product" : "products"}. Set {count === 1 ? "it" : "all"} to</span>
                  {GST_CHOICES.map((g) => <button key={g} type="button" onClick={() => change((r) => r.gst_rate === null && r.gst_written === written, withGst(g))} className="rounded-full border border-border bg-card px-3 py-1 font-medium">{g}%</button>)}
                </div>
              ))}
            </div>
          )}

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
                      <td className="p-2">
                        <select value={r.gst_rate ?? ""} onChange={(e) => change((x) => x.index === r.index, withGst(Number(e.target.value)))} aria-label={`GST of ${r.name}`} className={`border rounded p-1 bg-background text-foreground ${r.gst_rate === null ? "border-red-600" : "border-border"}`}>
                          {r.gst_rate === null && <option value="" disabled>Choose</option>}
                          {GST_CHOICES.map((g) => <option key={g} value={g}>{g}%</option>)}
                        </select>
                      </td>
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