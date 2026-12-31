import UpiQr from "@/components/upi-qr";
import { showExact } from "@/lib/upi";
import { numberToWordsINR } from "@/lib/number-to-words";
import { formatMoney, formatNumber, roundMoney } from "@/lib/money";

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });

// The bill on A5 paper, sideways (210 x 148 mm). The same details and amounts as the normal bill, placed side by side.
// A long bill goes on to a second page, with the column names on top again.
export default function BillA5({ invoice, lines, title, noLabel, isInvoice, isInterState, inclusive, taxableTotal, totalTax, totalSplit, correctedOn, upi }: {
  invoice: any; lines: any[]; title: string; noLabel: string; isInvoice: boolean; isInterState: boolean; inclusive: boolean;
  taxableTotal: number; totalTax: number; totalSplit: { cgst: number; sgst: number }; correctedOn?: string; upi: { link: string; amount: number; upiId: string } | null;
}) {
  const org = invoice.organizations ?? {};
  const who = invoice.customers ?? {};
  const cell = "border border-black px-[1.2mm] py-[0.6mm]";
  const num = `${cell} text-right whitespace-nowrap`;
  const totals: [string, string][] = [[inclusive ? "Subtotal (incl. GST)" : "Subtotal", formatNumber(invoice.subtotal)]];
  if (Number(invoice.discount) > 0) totals.push(["Discount", `-${formatNumber(invoice.discount)}`]);
  if (!inclusive) {
    if (isInterState) totals.push(["IGST", formatNumber(totalTax)]);
    else totals.push(["CGST", formatNumber(totalSplit.cgst)], ["SGST", formatNumber(totalSplit.sgst)]);
  }
  if (roundMoney(Number(invoice.round_off)) !== 0) totals.push(["Round Off", formatNumber(invoice.round_off)]);

  return (
    <div className="bill-a5 mx-auto bg-white text-black" style={{ width: "210mm", padding: "6mm", boxSizing: "border-box", WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone", fontSize: "3.1mm", lineHeight: "4mm" }}>
      <div className="flex flex-col border border-black p-[2.5mm]" style={{ minHeight: "135mm", boxSizing: "border-box", WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" }}>
        <div className="flex gap-[4mm] border-b border-black pb-[2mm] mb-[2mm]" style={{ breakInside: "avoid" }}>
          <div className="flex gap-[2.5mm] min-w-0" style={{ flex: "1.35 1 0" }}>
            {org.logo_url && <img src={org.logo_url} alt="" className="object-contain shrink-0" style={{ width: "16mm", height: "16mm" }} />}
            <div className="min-w-0 break-words">
              <p className="font-bold" style={{ fontSize: "4.6mm", lineHeight: "5.2mm" }}>{org.name}</p>
              {org.address && <p>{org.address}</p>}
              {org.phone && <p>Ph: {org.phone}</p>}
              {org.gst_number && <p className="font-semibold">GSTIN: {org.gst_number}</p>}
            </div>
          </div>
          <div className="min-w-0 break-words border-l border-black pl-[3mm]" style={{ flex: "1 1 0" }}>
            <p className="font-semibold">Bill To:</p>
            <p>{who.name ?? "Walk-in Customer"}</p>
            {who.address && <p>{who.address}</p>}
            {who.phone && <p>Ph: {who.phone}</p>}
            {who.gst && <p>GSTIN: {who.gst}</p>}
            {invoice.place_of_supply && <p><span className="font-semibold">Place of Supply:</span> {invoice.place_of_supply}</p>}
          </div>
          <div className="text-right shrink-0">
            <p className="font-bold uppercase" style={{ fontSize: "4.4mm", lineHeight: "5.2mm" }}>{title}</p>
            <p>{noLabel}: <span className="font-semibold">{invoice.invoice_number}</span></p>
            <p>Date: {day(invoice.created_at)}</p>
            {correctedOn && <p>Corrected on: {day(correctedOn)}</p>}
            {isInvoice ? <p>Payment Mode: <span className="capitalize">{invoice.payment_method}</span></p> : invoice.valid_until ? <p>Valid until: {day(invoice.valid_until)}</p> : null}
          </div>
        </div>

        <table className="w-full border-collapse" style={{ fontSize: "2.9mm", lineHeight: "3.6mm" }}>
          <thead>
            <tr>
              <th className={cell}>S.No</th><th className={`${cell} text-left w-full`}>Particulars</th><th className={cell}>HSN</th><th className={cell}>Qty</th>
              <th className={`${cell} whitespace-nowrap`}>{inclusive ? "Rate (incl. GST)" : "Rate"}</th><th className={cell}>GST%</th>
              {isInterState ? <th className={cell}>IGST</th> : <><th className={cell}>CGST</th><th className={cell}>SGST</th></>}
              <th className={cell}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((item, i) => (
              <tr key={item.id} style={{ breakInside: "avoid" }}>
                <td className={`${cell} text-center`}>{i + 1}</td>
                <td className={cell}>{item.products?.name} {item.products?.sku && <span className="text-slate-600" style={{ fontSize: "2.5mm" }}>({item.products.sku})</span>}</td>
                <td className={`${cell} text-center`}>{item.products?.hsn ?? "-"}</td>
                <td className={`${cell} text-center`}>{item.quantity}</td>
                <td className={num}>{formatNumber(item.unit_price)}</td>
                <td className={`${cell} text-center`}>{item.tax_rate ?? "-"}</td>
                {isInterState ? <td className={num}>{formatNumber(item.lineTax)}</td> : <><td className={num}>{formatNumber(item.split.cgst)}</td><td className={num}>{formatNumber(item.split.sgst)}</td></>}
                <td className={num}>{formatNumber(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex gap-[4mm] pt-[2mm] mt-auto" style={{ breakInside: "avoid" }}>
          <div className="min-w-0 flex-1 space-y-[1.2mm]">
            <p><span className="font-semibold">Amount in Words:</span> {numberToWordsINR(roundMoney(Number(invoice.total)))}</p>
            {inclusive && (
              <p><span className="font-semibold">GST included in the total:</span> Taxable value {formatMoney(taxableTotal)}, {isInterState ? `IGST ${formatMoney(totalTax)}` : `CGST ${formatMoney(totalSplit.cgst)}, SGST ${formatMoney(totalSplit.sgst)}`}, Total GST {formatMoney(totalTax)}</p>
            )}
            {isInvoice ? (
              <p>Amount Paid: {formatMoney(invoice.amount_paid)}{Number(invoice.amount_due) > 0 && <span className="font-semibold"> · Balance Due: {formatMoney(invoice.amount_due)}</span>}</p>
            ) : (
              <p className="font-semibold">This is a {title.toLowerCase()}, not a tax invoice. Prices include GST.</p>
            )}
            {upi && (
              <div className="flex items-center gap-[2.5mm]">
                <UpiQr link={upi.link} size={84} label={`UPI QR for ${showExact(upi.amount)}`} />
                <div className="min-w-0"><p className="font-semibold">Pay the balance of {showExact(upi.amount)} by UPI</p><p className="break-all">{upi.upiId}</p></div>
              </div>
            )}
            {org.invoice_footer_text && <p className="border-t border-black pt-[1mm]" style={{ fontSize: "2.6mm", lineHeight: "3.3mm" }}>{org.invoice_footer_text}</p>}
            <p className="text-slate-600" style={{ fontSize: "2.5mm", lineHeight: "3.2mm" }}>This is a computer generated invoice.</p>
          </div>
          <div className="shrink-0 flex flex-col justify-between" style={{ width: "62mm" }}>
            <table className="w-full border-collapse">
              <tbody>
                {totals.map(([l, v]) => <tr key={l}><td className={cell}>{l}</td><td className={num}>{v}</td></tr>)}
                <tr className="font-bold" style={{ fontSize: "3.9mm", lineHeight: "4.8mm" }}><td className={cell}>Grand Total</td><td className={num}>{formatMoney(invoice.total)}</td></tr>
              </tbody>
            </table>
            <p className="self-end border-t border-black pt-[0.8mm] px-[2mm]" style={{ marginTop: "11mm" }}>Authorized Signatory</p>
          </div>
        </div>
      </div>
    </div>
  );
}
