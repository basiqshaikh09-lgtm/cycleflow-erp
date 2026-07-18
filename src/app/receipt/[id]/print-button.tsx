"use client";

export default function PrintButton() {
  return (
    <div className="flex gap-2 justify-center">
      <button
        onClick={() => window.print()}
        className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
      >
        Print / Save as PDF
      </button>
    </div>
  );
}