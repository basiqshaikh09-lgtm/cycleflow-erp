"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import ProductRowActions from "./product-row-actions";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { useSearchParams } from "next/navigation";
interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  purchase_price: number | null;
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
  canManage,
  currentSort,
  currentDir,
  organizationId,
}: {
  products: Product[];
  isAdmin: boolean;
  canManage: boolean;
  currentSort: string;
  currentDir: string;
  organizationId: string;
}) {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    Object.fromEntries(ALL_COLUMNS.map((c) => [c.key, c.key !== "purchase_price" || canManage]))
  );
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [, forceUpdate] = useState(0);
  const closing = useRef(false);

  function sortLink(column: string) {
    const nextDir = currentSort === column && currentDir === "asc" ? "desc" : "asc";
    const sp = new URLSearchParams(searchParams.toString()); // keeps the search and the filters
    sp.set("sort", column);
    sp.set("dir", nextDir);
    sp.delete("page");
    return `/products?${sp.toString()}`;
  }

  function sortIndicator(column: string) {
    if (currentSort !== column) return "";
    return currentDir === "asc" ? " ▲" : " ▼";
  }

  function handleStockAdded(productId: string, newStock: number) {
    const product = products.find((p) => p.id === productId);
    if (product) {
      product.stock = newStock;
      forceUpdate((n) => n + 1);
    }
  }

  async function savePrice(productId: string) {
    if (editingPriceId !== productId || closing.current) return; // Enter also leaves the box: save once
    closing.current = true;
    setTimeout(() => { closing.current = false; }, 0);
    setEditingPriceId(null);
    const newPrice = Number(editValue);
    if (editValue.trim() === "" || !Number.isFinite(newPrice) || newPrice < 0) {
      toast.error("Enter a valid price. The old price was kept.");
      return;
    }
    const product = products.find((p) => p.id === productId);
    const oldPrice = product?.selling_price ?? 0;
    if (Number(oldPrice) === newPrice) return; // nothing changed

    const { error } = await supabase.from("products").update({ selling_price: newPrice }).eq("id", productId);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    await supabase.from("price_change_log").insert({
      organization_id: organizationId,
      product_id: productId,
      old_price: oldPrice,
      new_price: newPrice,
    });

    toast.success("Price updated.");
    if (product) product.selling_price = newPrice;
    forceUpdate((n) => n + 1);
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
        <button onClick={() => setShowColumnMenu((v) => !v)} className="hidden sm:block text-xs border border-border rounded-md px-2.5 py-1 text-foreground">
          Columns
        </button>
        {showColumnMenu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setShowColumnMenu(false)} />
            <div className="absolute right-3 top-9 bg-popover border border-border rounded-xl shadow-lg p-3 z-20 w-48">
              {ALL_COLUMNS.filter((c) => c.key !== "purchase_price" || canManage).map((col) => (
                <label key={col.key} className="flex items-center gap-2 text-sm py-1 text-foreground">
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

      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-4 whitespace-nowrap text-foreground">
                <Link prefetch={false} href={sortLink("name")}>Name{sortIndicator("name")}</Link>
              </th>
              {visibleColumns.sku && (
                <th className="p-4 whitespace-nowrap text-foreground">
                  <Link prefetch={false} href={sortLink("sku")}>SKU{sortIndicator("sku")}</Link>
                </th>
              )}
              {visibleColumns.category && <th className="p-4 whitespace-nowrap text-foreground">Category</th>}
              {visibleColumns.purchase_price && <th className="p-4 whitespace-nowrap text-foreground">Purchase Price</th>}
              {visibleColumns.selling_price && (
                <th className="p-4 whitespace-nowrap text-foreground">
                  <Link prefetch={false} href={sortLink("selling_price")}>Selling Price{sortIndicator("selling_price")}</Link>
                </th>
              )}
              {visibleColumns.stock && (
                <th className="p-4 whitespace-nowrap text-foreground">
                  <Link prefetch={false} href={sortLink("stock")}>Stock{sortIndicator("stock")}</Link>
                </th>
              )}
              <th className="p-4"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-4 font-medium whitespace-nowrap text-foreground">{p.name}</td>
                {visibleColumns.sku && <td className="p-4 whitespace-nowrap text-foreground">{p.sku}</td>}
                {visibleColumns.category && <td className="p-4 capitalize whitespace-nowrap text-foreground">{p.category}</td>}
                {visibleColumns.purchase_price && <td className="p-4 whitespace-nowrap text-foreground">₹{p.purchase_price}</td>}
                {visibleColumns.selling_price && (
                  <td className="p-4 whitespace-nowrap">
                    {!canManage ? (
                      <span className="px-1 text-foreground">₹{p.selling_price}</span>
                    ) : editingPriceId === p.id ? (
                      <input
                        autoFocus
                        type="number"
                        step="0.01"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => savePrice(p.id)}
                        onKeyDown={(e) => e.key === "Enter" && savePrice(p.id)}
                        className="w-24 border border-border rounded p-1"
                      />
                    ) : (
                      <span
                        onClick={() => { setEditingPriceId(p.id); setEditValue(String(p.selling_price)); }}
                        className="cursor-pointer hover:bg-muted rounded px-1"
                        title="Click to edit"
                      >
                        ₹{p.selling_price}
                      </span>
                    )}
                  </td>
                )}
                {visibleColumns.stock && (
                  <td className="p-4 whitespace-nowrap">
                    <span className={p.stock <= p.min_stock ? "text-red-600 font-medium" : "text-foreground"}>{p.stock}</span>
                  </td>
                )}
                <td className="p-4">
                  <ProductRowActions
                    productId={p.id}
                    productName={p.name}
                    canDelete={isAdmin}
                    canEdit={canManage}
                    organizationId={organizationId}
                    onStockAdded={(newStock) => handleStockAdded(p.id, newStock)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sm:hidden divide-y divide-border">
        {products.map((p) => (
          <div key={p.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm text-foreground">{p.name}</span>
              <span className={p.stock <= p.min_stock ? "text-red-600 font-medium text-xs" : "text-xs text-muted-foreground"}>
                {p.stock} in stock
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{p.sku} • <span className="capitalize">{p.category}</span></span>
              <span className="text-foreground font-medium">₹{p.selling_price}</span>
            </div>
            <div className="flex items-center justify-end">
              <ProductRowActions
                productId={p.id}
                productName={p.name}
                canDelete={isAdmin}
                    canEdit={canManage}
                organizationId={organizationId}
                onStockAdded={(newStock) => handleStockAdded(p.id, newStock)}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}