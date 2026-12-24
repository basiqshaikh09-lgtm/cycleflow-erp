// UPI payments to the shop's own UPI ID. The customer's UPI app pays the shop's bank directly:
// CycleFlow only fills in the ID and the amount, and never knows whether the money arrived.

// Same rule as the database (2026-12-26-upi-qr.sql).
export function isUpiId(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,98}@[a-z][a-z0-9]{1,63}$/.test(value.trim().toLowerCase());
}

export function upiLink({ upiId, shopName, amount, note }: { upiId: string; shopName?: string | null; amount: number; note?: string }): string {
  const parts = [`pa=${upiId}`, `pn=${encodeURIComponent((shopName ?? "").trim() || "Shop")}`, `am=${amount.toFixed(2)}`, "cu=INR"];
  if (note) parts.push(`tn=${encodeURIComponent(note.slice(0, 50))}`);
  return `upi://pay?${parts.join("&")}`;
}

// Exact amount, with paise only when there are any: this must match what the UPI app shows.
export function showExact(amount: number): string {
  const paise = Math.round(amount * 100) % 100 !== 0;
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: paise ? 2 : 0, maximumFractionDigits: 2 })}`;
}
