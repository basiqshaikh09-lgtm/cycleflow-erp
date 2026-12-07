"use client";

export default function ThermalPrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="w-full bg-black text-white rounded p-2 mt-3 print:hidden"
    >
      Print
    </button>
  );
}