"use client";

export default function PrintQuotationButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground"
    >
      Print
    </button>
  );
}
