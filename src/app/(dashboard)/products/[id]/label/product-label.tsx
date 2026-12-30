"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import JsBarcode from "jsbarcode";
import { toEan13 } from "@/lib/barcode";
import PriceLabel, { LabelPaper } from "@/components/price-label";

export default function ProductLabel({
  product,
  orgName,
}: {
  product: any;
  orgName: string;
}) {
  const otherRef = useRef<SVGSVGElement>(null);

  // Standard shop barcodes (EAN-13 / UPC-A) are drawn by CycleFlow itself.
  // Any other text a shop typed in as a barcode is drawn as a Code 128 barcode.
  const ean = toEan13(product.barcode);
  const custom = !ean && typeof product.barcode === "string" && product.barcode.trim() ? product.barcode.trim() : null;

  useEffect(() => {
    if (custom && otherRef.current) {
      try {
        JsBarcode(otherRef.current, custom, { format: "CODE128", width: 2, height: 50, fontSize: 16, margin: 0, marginLeft: 20, marginRight: 20 });
      } catch {
        // cannot be drawn as a barcode, the rest of the label still prints
      }
    }
  }, [custom]);

  return (
    <div className="max-w-md mx-auto py-8 print:py-0 print:mx-0 print:max-w-none">
      <LabelPaper paper="roll" />
      <div className="mb-4 print:hidden text-center space-y-2">
        <button
          onClick={() => window.print()}
          className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium"
        >
          Print Label
        </button>
        <p className="text-xs text-muted-foreground">Sticker size: 50 mm wide, 30 mm high. In the print window choose paper 50 × 30 mm and scale 100%.</p>
        {!ean && !custom && (
          <p className="text-xs text-amber-600">
            This product has no barcode yet. Open{" "}
            <Link prefetch={false} href="/products/labels" className="underline">Barcode labels</Link>{" "}
            and press &quot;Create missing barcodes&quot;.
          </p>
        )}
      </div>

      <div className="mx-auto w-fit border border-dashed border-border print:border-0 print:mx-0">
        <div className="label-page">
          <PriceLabel shop={orgName} name={product.name} sku={product.sku} price={product.selling_price} ean={ean}>
            {custom && <svg ref={otherRef} style={{ width: "46mm", height: "14mm", flexShrink: 0 }} />}
          </PriceLabel>
        </div>
      </div>
    </div>
  );
}
