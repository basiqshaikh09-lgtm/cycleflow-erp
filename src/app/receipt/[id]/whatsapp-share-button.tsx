"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { billMessage, recallBillNumber, showNumber, whatsappNumber, whatsappUrl } from "@/lib/whatsapp";

// Shop staff (logged in) get a number box and a button that opens that customer's chat with the
// bill link ready. A customer who opens the link sees only a plain Share button.
// The link is built from the invoice id, not from the browser's address bar: right after a POS
// sale the address bar can still show /sales/pos, which sent customers to the login page.
export default function WhatsAppShareButton({
  invoiceId,
  customerPhone,
  invoiceNumber,
  total,
  shopName,
  docName,
}: {
  invoiceId: string;
  customerPhone?: string | null;
  invoiceNumber: string;
  total: number;
  shopName?: string | null;
  docName: string;
}) {
  const [staff, setStaff] = useState(false);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => {
      if (!data.session) return;
      setPhone(showNumber(recallBillNumber(invoiceId) || whatsappNumber(customerPhone)));
      setStaff(true);
    }).catch(() => {});
  }, [invoiceId, customerPhone]);

  function open(number: string) {
    const url = window.location.origin + "/receipt/" + encodeURIComponent(invoiceId);
    const onPhone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    window.open(whatsappUrl(number, billMessage(shopName, docName, invoiceNumber, total, url), onPhone), "_blank", "noopener,noreferrer");
  }

  if (!staff) {
    return (
      <button type="button" onClick={() => open("")} className="bg-green-700 text-white rounded-lg px-4 py-2 text-sm font-medium">
        Share on WhatsApp
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const number = whatsappNumber(phone);
        if (phone.trim() && !number) { setNote("Check the number. It should be a 10-digit mobile number."); return; }
        open(number);
        setNote(number ? "WhatsApp opened. Press Send there." : "WhatsApp opened. Choose the customer, then press Send.");
      }}
      className="w-full sm:w-auto"
    >
      <div className="flex gap-2">
        <input
          type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => { setPhone(e.target.value); setNote(""); }}
          placeholder="Customer number" aria-label="Customer WhatsApp number"
          className="flex-1 min-w-0 sm:w-40 border border-slate-400 bg-white text-slate-900 rounded-lg px-3 py-2 text-sm"
        />
        <button type="submit" className="bg-green-700 text-white rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap">Send on WhatsApp</button>
      </div>
      {note && <p role="status" className="text-xs text-slate-600 mt-1 text-center">{note}</p>}
    </form>
  );
}
