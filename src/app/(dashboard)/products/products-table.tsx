"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import ProductRowActions from "./product-row-actions";

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  purchase_price: number;
  selling_price: number;
  stock: number;
  min_stock: number;
}

const ALL_COLUMNS = [
  { key: "sku", label: "SKU" },
  { key: "category", label: "Category" },
  { key: "purchase_price", label: "Cost" },
  { key: "selling_price", label: "Price" },
  { key: "stock", label: "Stock" },
];

export default function ProductsTable({
  products,
  isAdmin,
  currentSort,
  currentDir,
}: {
  products: Product[];
  isAdmin: boolean;
  currentSort: string;
  currentDir: string;
}) {
  const supabase = createClient();
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    Object.fromEntries(ALL_COLUMNS.map((c) => [c.key, true]))
  );
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  function sortLink(column: string) {
    const nextDir = currentSort === column && currentDir === "asc" ? "desc" : "asc";
    return `/products?sort=${column}&dir=${nextDir}`;
  }

  function sortIndicator(column: string) {
    if (currentSort !== column) return "";
    return currentDir === "asc" ? " ▲" : " ▼";
  }

  async function savePrice(productId: string) {
    const newPrice = Number(editValue);
    if (isNaN(newPrice) || newPrice < 0) {
      toast.error("Enter a valid price.");
      setEditingPriceId(null);
      return;
    }
    const { error } = await supabase.from("products").update({ selling_price: newPrice }).eq("id", productId);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Price updated.");
      products.find((p) => p.id === productId)!.selling_price = newPrice;
    }
    setEditingPriceId(null);
  }

  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No products yet. Click "Add Product" to create your first one.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="px-3 py-1.5 border-b border-border flex justify-end relative">
        <button onClick={() => setShowColumnMenu((v) => !v)} className="text-xs border border-border rounded-md px-2.5 py-1 text-foreground">
          Columns
        </button>
        {showColumnMenu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setShowColumnMenu(false)} />
            <div className="absolute right-3 top-9 bg-popover border border-border rounded-lg shadow-lg p-2.5 z-20 w-44">
              {ALL_COLUMNS.map((col) => (
                <label key={col.key} className="flex items-center gap-2 text-xs py-1 text-foreground">
                  <input
                    type="checkbox"
                    checked={visibleColumns[col.key]}
                    onChange={() => setVisibleColumns((prev) => ({ ...prev, [col.key]: !prev[col.key] }))}
                  />
                  {col.label}
                </label>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">
                <Link href={sortLink("name")}>Name{sortIndicator("name")}</Link>
              </th>
              {visibleColumns.sku && (
                <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">
                  <Link href={sortLink("sku")}>SKU{sortIndicator("sku")}</Link>
                </th>
              )}
              {visibleColumns.category && <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Category</th>}
              {visibleColumns.purchase_price && <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Cost</th>}
              {visibleColumns.selling_price && (
                <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">
                  <Link href={sortLink("selling_price")}>Price{sortIndicator("selling_price")}</Link>
                </th>
              )}
              {visibleColumns.stock && (
                <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">
                  <Link href={sortLink("stock")}>Stock{sortIndicator("stock")}</Link>
                </th>
              )}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{p.name}</td>
                {visibleColumns.sku && <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{p.sku}</td>}
                {visibleColumns.category && <td className="px-3 py-1.5 capitalize whitespace-nowrap text-muted-foreground">{p.category}</td>}
                {visibleColumns.purchase_price && <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">₹{p.purchase_price}</td>}
                {visibleColumns.selling_price && (
                  <td className="px-3 py-1.5 whitespace-nowrap text-foreground">
                    {editingPriceId === p.id ? (
                      <input
                        autoFocus
                        type="number"
                        step="0.01"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => savePrice(p.id)}
                        onKeyDown={(e) => e.key === "Enter" && savePrice(p.id)}
                        className="w-20 border border-border rounded px-1 py-0.5 text-xs"
                      />
                    ) : (
                      <span
                        onClick={() => {
                          setEditingPriceId(p.id);
                          setEditValue(String(p.selling_price));
                        }}
                        className="cursor-pointer hover:bg-muted rounded px-1"
                        title="Click to edit"
                      >
                        ₹{p.selling_price}
                      </span>
                    )}
                  </td>
                )}
                {visibleColumns.stock && (
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <span className={p.stock <= p.min_stock ? "text-red-600 font-medium" : "text-foreground"}>{p.stock}</span>
                  </td>
                )}
                <td className="px-3 py-1.5">
                  <ProductRowActions productId={p.id} productName={p.name} canDelete={isAdmin} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}