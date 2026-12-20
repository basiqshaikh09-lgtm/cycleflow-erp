"use client";

// Opens WhatsApp with a message that links to this bill.
// The link is built from the invoice id when the button is pressed, not from the
// browser's address bar: right after a POS sale the address bar can still show
// /sales/pos, which sent customers to the login page.

function whatsappNumber(phone?: string | null): string {
  const digits = phone ? phone.replace(/[^0-9]/g, "") : "";
  if (digits.length === 10) return "91" + digits; // 98765 43210
  if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1); // 098765 43210
  if (digits.length === 12 && digits.startsWith("91")) return digits; // +91 98765 43210
  return ""; // unknown format: let the shop pick the chat in WhatsApp
}

export default function WhatsAppShareButton({
  invoiceId,
  customerPhone,
  invoiceNumber,
  total,
}: {
  invoiceId: string;
  customerPhone?: string | null;
  invoiceNumber: string;
  total: number;
}) {
  function share() {
    const billUrl = window.location.origin + "/receipt/" + encodeURIComponent(invoiceId);
    const messageText =
      "Here is your invoice " + invoiceNumber + " for Rs. " + total.toFixed(0) + ". View it here: " + billUrl;
    const encodedMessage = encodeURIComponent(messageText);
    const number = whatsappNumber(customerPhone);
    const whatsappUrl = number
      ? "https://wa.me/" + number + "?text=" + encodedMessage
      : "https://wa.me/?text=" + encodedMessage;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <button
      type="button"
      onClick={share}
      className="bg-green-600 text-white rounded-lg px-4 py-2 text-sm font-medium"
    >
      Share on WhatsApp
    </button>
  );
}
