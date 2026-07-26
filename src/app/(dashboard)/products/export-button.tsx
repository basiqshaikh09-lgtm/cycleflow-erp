"use client";

export default function ExportButton({ products }: { products: any[] }) {
  function handleExport() {
    const headers = ["name", "sku", "barcode", "category", "brand", "purchase_price", "selling_price", "mrp", "stock", "min_stock"];
    const rows = products.map((p) => headers.map((h) => `"${(p[h] ?? "").toString().replace(/"/g, '""')}"`).join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `products-export-${Date.now()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button onClick={handleExport} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">
      Export CSV
    </button>
  );
}