"use client";

import { createPortal } from "react-dom";
import { formatMoney } from "@/lib/money";
import { dueOf, paidOf, type OfflineBill } from "@/lib/offline-bill";
import { showNumber } from "@/lib/whatsapp";

const METHOD: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit: "Credit" };

// The paper for a sale made without internet. It is not a tax invoice: no GST details and no bill number.
export default function OfflineSlip({ bill, onClose, closeLabel }: { bill: OfflineBill; onClose: () => void; closeLabel: string }) {
  const paid = paidOf(bill);
  const due = dueOf(bill);
  const name = bill.newCustomer?.name ?? bill.customerName;
  const phone = bill.newCustomer?.phone ?? bill.phone;
  // outside the page itself, so that printing prints only the slip (see globals.css)
  return createPortal(
    <div className="offline-slip fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 print:static print:bg-transparent print:p-0" role="dialog" aria-modal="true" aria-label={`Slip ${bill.slipNo}`}>
      <div className="light-only mx-auto w-full max-w-xs rounded-lg bg-white p-4 text-xs text-black print:max-w-[72mm] print:rounded-none print:p-0">
        <div className="text-center">
          <p className="text-sm font-bold">{bill.shop.name}</p>
          {bill.shop.address && <p>{bill.shop.address}</p>}
          {bill.shop.phone && <p>{bill.shop.phone}</p>}
          <p className="mt-2 font-bold">TEMPORARY SLIP</p>
          <p className="text-base font-bold">{bill.slipNo}</p>
          <p>{new Date(bill.madeAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
        <div className="my-2 border-t border-dashed border-black" />
        {name && <p>Customer: {name}{phone ? `, ${showNumber(phone) || phone}` : ""}</p>}
        <table className="w-full">
          <tbody>
            {bill.items.map((i) => (
              <tr key={i.product_id} className="align-top">
                <td className="py-0.5 pr-2">{i.name}<br />{i.quantity} × {formatMoney(i.unit_price)}</td>
                <td className="py-0.5 text-right whitespace-nowrap">{formatMoney(i.quantity * i.unit_price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="my-2 border-t border-dashed border-black" />
        {bill.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{formatMoney(bill.discount)}</span></div>}
        <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{formatMoney(bill.total)}</span></div>
        <div className="flex justify-between">
          <span>Paid{bill.amountPaid > 0 ? ` (${METHOD[bill.paymentMethod] ?? bill.paymentMethod}${bill.split && bill.split.amount > 0 ? ` + ${METHOD[bill.split.method] ?? bill.split.method}` : ""})` : ""}</span>
          <span>{formatMoney(paid)}</span>
        </div>
        {due > 0 && <div className="flex justify-between font-bold"><span>To pay later</span><span>{formatMoney(due)}</span></div>}
        <div className="my-2 border-t border-dashed border-black" />
        <p className="text-center text-[11px]">This is not a tax invoice. Your bill is made when the shop&apos;s internet is back. Keep this slip.</p>
        <div className="mt-4 space-y-2 print:hidden">
          {due > 0 && <p className="text-center text-[11px] font-semibold text-red-700">Not fully paid: please print this slip or write it down.</p>}
          <button type="button" onClick={() => window.print()} className="w-full rounded-md bg-black p-2.5 text-sm font-medium text-white">Print slip</button>
          <button type="button" onClick={onClose} className="w-full rounded-md border border-gray-400 p-2 text-sm font-medium text-black">{closeLabel}</button>
          <p className="text-center text-[11px] text-gray-600">Saved on this computer. It uploads by itself when the internet is back.</p>
        </div>
      </div>
    </div>,
    document.body
  );
}
