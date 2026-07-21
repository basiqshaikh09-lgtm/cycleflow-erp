"use client";

import { useEffect, useRef } from "react";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";

export default function ProductLabel({
  product,
  orgName,
}: {
  product: any;
  orgName: string;
}) {
  const qrRef = useRef<HTMLCanvasElement>(null);
  const barcodeRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (qrRef.current) {
      QRCode.toCanvas(qrRef.current, product.id, { width: 120, margin: 1 });
    }
    if (barcodeRef.current && product.barcode) {
      try {
        JsBarcode(barcodeRef.current, product.barcode, {
          width: 1.5,
          height: 50,
          fontSize: 12,
        });
      } catch {
        // invalid barcode format, skip silently
      }
    }
  }, [product]);

  return (
    <div className="max-w-md mx-auto py-8 print:py-0">
      <div className="mb-4 print:hidden text-center">
        <button
          onClick={() => window.print()}
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          Print Label
        </button>
      </div>

      <div className="border rounded-xl p-6 text-center space-y-3 print:border-2">
        <p className="text-xs text-slate-500">{orgName}</p>
        <p className="font-semibold">{product.name}</p>
        <p className="text-sm text-slate-500">SKU: {product.sku}</p>
        <p className="text-lg font-bold">₹{product.selling_price}</p>

        <div className="flex justify-center">
          <canvas ref={qrRef} />
        </div>

        {product.barcode && (
          <div className="flex justify-center">
            <svg ref={barcodeRef} />
          </div>
        )}
      </div>
    </div>
  );
}