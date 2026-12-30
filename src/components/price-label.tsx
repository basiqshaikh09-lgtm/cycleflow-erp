import { ean13Svg } from "@/lib/barcode";
import { formatMoney } from "@/lib/money";

// One sticker, exactly 50 mm wide and 30 mm high.
// The barcode is 42.375 mm wide, so each thin line is 0.375 mm: 3 dots of a normal (203 dpi) label printer, which prints it sharp.
export default function PriceLabel({ shop, name, sku, price, ean, children }: { shop: string; name: string; sku: string | null; price: number | null; ean: string | null; children?: React.ReactNode }) {
  return (
    <div className="price-label light-only" style={{ width: "50mm", height: "30mm", padding: "1.5mm 2mm", boxSizing: "border-box", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#fff", color: "#000", fontFamily: "Arial, Helvetica, sans-serif", textAlign: "center" }}>
      <div>
        <p style={{ fontSize: "2.3mm", lineHeight: "2.7mm", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{shop}</p>
        <p style={{ fontSize: "2.7mm", lineHeight: "2.9mm", fontWeight: 700, maxHeight: "5.8mm", overflow: "hidden", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflowWrap: "anywhere" }}>{name}</p>
      </div>
      {ean ? <div style={{ width: "42.375mm", margin: "0 auto", lineHeight: 0, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: ean13Svg(ean, { height: 21 }) }} /> : children}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2mm", lineHeight: "3.6mm" }}>
        <span style={{ fontSize: "2.4mm", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{sku ?? ""}</span>
        <span style={{ fontSize: "3.6mm", fontWeight: 700, whiteSpace: "nowrap" }}>{formatMoney(price)}</span>
      </div>
    </div>
  );
}

// Tells the printer the paper size. No page margin = the browser has no place for its web address, date and page number.
// roll: one sticker is one page. a4: 36 stickers of 50 x 30 mm on a sheet, 4 across and 9 down.
export function LabelPaper({ paper }: { paper: "roll" | "a4" }) {
  const css = `
@page { size: ${paper === "roll" ? "50mm 30mm" : "210mm 297mm"}; margin: 0; }
@media print {
  html, body { display: block !important; height: auto !important; min-height: 0 !important; margin: 0 !important; background: #fff !important; }
  body * { min-height: 0 !important; }
  .label-page { break-after: page; break-inside: avoid; }
  .label-page:last-child { break-after: auto; }
}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
