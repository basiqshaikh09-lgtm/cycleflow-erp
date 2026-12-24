"use client";

// A name typed as "=..." or "@..." must stay text when the file is opened in Excel
function csvCell(value: unknown): string {
  let text = (value ?? "").toString();
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function ExportButton({ products }: { products: any[] }) {
  function handleExport() {
    const headers = ["name", "sku", "barcode", "category", "brand", "purchase_price", "selling_price", "mrp", "stock", "min_stock"];
    const rows = products.map((p) => headers.map((h) => csvCell(p[h])).join(","));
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