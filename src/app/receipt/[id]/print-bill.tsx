"use client";

import { useEffect, useState } from "react";

type Paper = "a4" | "a5";
const KEY = "cycleflow-bill-paper";

// The page margin is 0, so the browser has no place for its web address and date.
// The white space around the bill is made by the bill itself, on every page (box-decoration-break).
const A4 = `
.bill-a5 { display: none; }
@page { margin: 0; }
@media print { .bill-a4-frame { padding: 10mm !important; max-width: none !important; -webkit-box-decoration-break: clone; box-decoration-break: clone; } .bill-a4 tr { break-inside: avoid; } }`;

const A5 = `
.bill-a5 { display: none; }
@page { size: 210mm 148mm; margin: 0; }
@media print { .bill-a4 { display: none !important; } .bill-a5 { display: block; } }
@media screen and (min-width: 840px) { .bill-a4 { display: none !important; } .bill-a5 { display: block; } }`;

// Paper for the bill, remembered on this computer. A5 sideways has its own layout, so the bill fits on half an A4 sheet.
export default function PrintBill() {
  const [paper, setPaper] = useState<Paper>("a4");
  useEffect(() => {
    try { if (localStorage.getItem(KEY) === "a5") setPaper("a5"); } catch { /* private window: A4 */ }
  }, []);
  function choose(p: Paper) {
    setPaper(p);
    try { localStorage.setItem(KEY, p); } catch { /* not remembered, still works */ }
  }
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: paper === "a5" ? A5 : A4 }} />
      <div role="group" aria-label="Paper size" className="inline-flex rounded-lg border border-slate-400 overflow-hidden text-sm">
        {([["a4", "A4"], ["a5", "A5 sideways"]] as const).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={paper === v} onClick={() => choose(v)} className={`px-3 py-2 font-medium ${paper === v ? "bg-slate-800 text-white" : "bg-white text-slate-900"}`}>{l}</button>
        ))}
      </div>
      <button type="button" onClick={() => window.print()} className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium">Print / Save as PDF</button>
    </>
  );
}
