"use client";

import { useCallback, useEffect, useState } from "react";

type Paper = "a4" | "a5";
const KEY = "cycleflow-bill-paper";

// The page margin is 0, so the browser has no place for its web address and date.
// The white space around the bill is made by the bill itself, on every page (box-decoration-break).
const both = `
@media print { .bill-a4-frame { max-width: none !important; -webkit-box-decoration-break: clone; box-decoration-break: clone; } .bill-a4 tr, .bill-a4 > *:not(.bill-items) { break-inside: avoid; } }`;
const A4 = `${both}
@page { margin: 0; }
@media print { .bill-a4-frame { padding: 10mm !important; } }`;

// A5 sideways is exactly as wide as A4 but half as high: the same bill, with less empty space and
// letters just small enough to fit on one page.
const small = `
  .bill-a4 { zoom: var(--bill-zoom, 0.7); padding: 14px !important; }
  .bill-a4, .bill-a4 * { line-height: 1.28 !important; }
  .bill-a4 > * { margin-bottom: 7px !important; }
  .bill-a4 td, .bill-a4 th { padding: 2px 5px !important; }
  .bill-a4 .bill-sku { display: inline; margin-left: 5px; }
  .bill-a4 .bill-upi { padding: 6px !important; }
  .bill-a4 .bill-upi svg, .bill-a4 .bill-upi img, .bill-a4 .bill-upi canvas { width: 96px !important; height: 96px !important; }
  .bill-a4 > *:first-child, .bill-a4 > *:nth-child(2) { padding-bottom: 6px !important; }
  .bill-a4 > *:last-child { margin-bottom: 0 !important; padding-top: 0 !important; }
  .bill-a4 table { margin-bottom: 0 !important; }
  .bill-a4 .bill-sign { margin-top: 20px !important; }`;
const A5 = `${both}
@page { size: 210mm 148mm; margin: 0; }
@media print { .bill-a4-frame { padding: 6mm !important; } ${small} }
@media screen and (min-width: 840px) { .bill-a4-frame { max-width: 198mm !important; } ${small} }`;

const ROOM = (135 / 25.4) * 96; // px on one A5 page: 148 mm less the white edge

// Largest letters with which the bill fits on one page. A long bill gets normal letters and goes on to the next page.
function fit() {
  const root = document.documentElement;
  const bill = document.querySelector<HTMLElement>(".bill-a4");
  if (!bill || window.innerWidth < 840) { root.style.removeProperty("--bill-zoom"); return; }
  for (let z = 100; z >= 68; z -= 2) {
    root.style.setProperty("--bill-zoom", String(z / 100));
    if (bill.getBoundingClientRect().height <= ROOM) return;
  }
  root.style.setProperty("--bill-zoom", "0.84");
}

export default function PrintBill() {
  const [paper, setPaper] = useState<Paper>("a4");
  useEffect(() => {
    try { if (localStorage.getItem(KEY) === "a5") setPaper("a5"); } catch { /* private window: A4 */ }
  }, []);
  const refit = useCallback(() => { if (paper === "a5") fit(); }, [paper]);
  useEffect(() => {
    refit();
    const later = setTimeout(refit, 600); // the payment QR and the letters may arrive a moment later
    window.addEventListener("beforeprint", refit);
    window.addEventListener("resize", refit);
    return () => { clearTimeout(later); window.removeEventListener("beforeprint", refit); window.removeEventListener("resize", refit); };
  }, [refit]);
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
