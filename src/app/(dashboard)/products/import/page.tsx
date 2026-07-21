"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

interface ParsedRow {
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  purchase_price: string;
  selling_price: string;
  mrp?: string;
  stock?: string;
  min_stock?: string;
}

export default function ImportProductsPage() {
  const router = useRouter();
  const supabase = createClient();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);

    Papa.parse<ParsedRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setRows(results.data);
      },
      error: () => {
        toast.error("Failed to parse CSV file.");
      },
    });
  }

  async function handleImport() {
    if (rows.length === 0) {
      toast.error("No rows to import.");
      return;
    }

    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (!org) {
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

    const payload = validRows.map((r) => ({
      organization_id: org.id,
      name: r.name,
      sku: r.sku,
      barcode: r.barcode || null,
      category: r.category || "accessory",
      brand: r.brand || null,
      purchase_price: Number(r.purchase_price) || 0,
      selling_price: Number(r.selling_price) || 0,
      mrp: r.mrp ? Number(r.mrp) : null,
      stock: Number(r.stock) || 0,
      min_stock: Number(r.min_stock) || 0,
    }));

    const { error, count } = await supabase
      .from("products")
      .insert(payload, { count: "exact" });

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`Imported ${count ?? validRows.length} products.`);
    router.push("/products");
    router.refresh();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Import Products</h1>
        <p className="text-slate-500">
          Upload a CSV with columns: name, sku, barcode, category, brand,
          purchase_price, selling_price, mrp, stock, min_stock
        </p>
      </div>

      <div className="bg-white rounded-2xl border p-8 space-y-4">
        <input
          type="file"
          accept=".csv"
          onChange={handleFile}
          className="block w-full text-sm"
        />

        {fileName && (
          <p className="text-sm text-slate-500">
            {fileName} — {rows.length} rows found
          </p>
        )}

        {rows.length > 0 && (
          <div className="overflow-x-auto border rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">SKU</th>
                  <th className="p-2">Category</th>
                  <th className="p-2">Selling Price</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 10).map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-2">{r.name}</td>
                    <td className="p-2">{r.sku}</td>
                    <td className="p-2">{r.category}</td>
                    <td className="p-2">{r.selling_price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 10 && (
              <p className="p-2 text-xs text-slate-400">
                ...and {rows.length - 10} more rows
              </p>
            )}
          </div>
        )}

        <button
          onClick={handleImport}
          disabled={loading || rows.length === 0}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Importing..." : `Import ${rows.length} Products`}
        </button>
      </div>
    </div>
  );
}