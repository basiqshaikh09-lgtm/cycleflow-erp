"use client";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium"
    >
      Print labels
    </button>
  );
}
