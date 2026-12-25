"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import JsBarcode from "jsbarcode";
import { ean13Svg, toEan13 } from "@/lib/barcode";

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
        JsBarcode(otherRef.current, custom, { format: "CODE128", width: 1.5, height: 50, fontSize: 12 });
      } catch {
        // cannot be drawn as a barcode, the number is still printed below
      }
    }
  }, [custom]);

  return (
    <div className="max-w-md mx-auto py-8 print:py-0">
      <div className="mb-4 print:hidden text-center">
        <button
          onClick={() => window.print()}
          className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium"
        >
          Print Label
        </button>
      </div>

      <div className="border rounded-xl p-6 text-center space-y-3 print:border-2 bg-white text-black">
        <p className="text-xs text-slate-500">{orgName}</p>
        <p className="font-semibold">{product.name}</p>
        <p className="text-sm text-slate-500">SKU: {product.sku}</p>
        <p className="text-lg font-bold">₹{product.selling_price}</p>

        {ean ? (
          <div className="mx-auto w-64" dangerouslySetInnerHTML={{ __html: ean13Svg(ean, { moduleWidth: 2, height: 90 }) }} />
        ) : custom ? (
          <div className="flex justify-center">
            <svg ref={otherRef} />
          </div>
        ) : (
          <p className="text-xs text-slate-500 print:hidden">
            This product has no barcode yet. Open{" "}
            <Link prefetch={false} href="/products/labels" className="underline">Barcode labels</Link>{" "}
            and press &quot;Create missing barcodes&quot;.
          </p>
        )}
      </div>
    </div>
  );
}
