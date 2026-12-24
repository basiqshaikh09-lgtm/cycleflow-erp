// Sending a bill link on WhatsApp. A website can only open the chat with the message ready;
// the person presses Send in WhatsApp.

// Indian mobile numbers only, as 91XXXXXXXXXX. Anything else gives "".
export function whatsappNumber(phone?: string | null): string {
  let digits = (phone ?? "").replace(/[^0-9]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2); // +91 98765 43210
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1); // 098765 43210
  return /^[6-9][0-9]{9}$/.test(digits) ? "91" + digits : "";
}

// 919876543210 -> 98765 43210
export function showNumber(number: string): string {
  return number.length === 12 ? `${number.slice(2, 7)} ${number.slice(7)}` : number;
}

export function billMessage(shopName: string | null | undefined, docName: string, number: string, total: number, url: string): string {
  const thanks = shopName ? `Thank you for shopping at ${shopName}. ` : "";
  return `${thanks}Your ${docName} ${number} for Rs. ${total.toFixed(0)}: ${url}`;
}

// On a computer, wa.me stops at a "Continue to chat" page first, so WhatsApp Web is opened directly.
// Without a number, WhatsApp lets the person choose the chat.
export function whatsappUrl(number: string, message: string, onPhone: boolean): string {
  const text = encodeURIComponent(message);
  if (!number) return `https://wa.me/?text=${text}`;
  return onPhone ? `https://wa.me/${number}?text=${text}` : `https://web.whatsapp.com/send?phone=${number}&text=${text}`;
}

// The number typed at billing, handed to the bill page inside this browser tab only (never in the address).
const KEY = "bill-whatsapp:";
export function rememberBillNumber(invoiceId: string, number: string) {
  try { if (number) window.sessionStorage.setItem(KEY + invoiceId, number); } catch { /* storage blocked: the box starts empty */ }
}
export function recallBillNumber(invoiceId: string): string {
  try { return window.sessionStorage.getItem(KEY + invoiceId) ?? ""; } catch { return ""; }
}
