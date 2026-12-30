// Correcting a finished bill: small sums and words for the screen.
// The database (edit_sale) works everything out again by itself and checks every rule.
import { roundMoney } from "@/lib/money";

export function canEditBills(role: string | null): boolean {
  return role === "owner" || role === "admin" || role === "manager";
}

export const REASONS = ["Defect, price reduced", "Wrong item", "Wrong quantity", "Wrong price", "Wrong discount", "Wrong customer", "Wrong payment type"];

export interface EditMoney {
  extra: number; // paid more than the new total
  due: number; // still to pay
  paidIfNothingBack: number | null; // what was paid at the counter if no money was given back; null = can't be (later payments alone are more)
}

// total: the new total. paid: paid when the bill was made. later: payments after that.
export function editMoney(total: number, paid: number, later: number): EditMoney {
  const extra = Math.max(paid + later - total, 0);
  return { extra, due: Math.max(total - paid - later, 0), paidIfNothingBack: total - later >= 0 ? total - later : null };
}

// What was paid when the bill was made = all payments less the later ones.
export function paidAtCounter(amountPaid: number, payments: { amount: number | string }[]): { paid: number; later: number } {
  const later = payments.reduce((s, p) => s + Number(p.amount), 0);
  return { paid: Math.max(roundMoney((amountPaid - later) * 100) / 100, 0), later };
}

// The customer pays the rest now. On a bill of today it goes into the bill's own payment (withBill).
// On an older bill, or by another way of paying, it is a payment of its own, dated today (separate).
export function collectNow(rest: number, sameDayAndType: boolean): { withBill: number; separate: number } {
  return sameDayAndType ? { withBill: rest, separate: 0 } : { withBill: 0, separate: rest };
}

export interface EditLine { quantity: string; price: string }

// "" and "abc" are not numbers; quantity is a whole number above zero
export function readLine(l: EditLine): { quantity: number; price: number } | null {
  if (!/^\d{1,6}$/.test(l.quantity.trim()) || !/^\d{1,8}(\.\d{0,2})?$/.test(l.price.trim())) return null;
  const quantity = Number(l.quantity);
  return quantity > 0 ? { quantity, price: Number(l.price) } : null;
}

// Why this bill can't be corrected, or null.
export function whyNotEditable(b: { type: string; hasReturn: boolean; writtenOff: number; oldStyle: boolean; day: string; lockedThrough: string | null }): string | null {
  if (b.type !== "invoice") return "Only finished bills can be corrected here.";
  if (b.lockedThrough && b.day <= b.lockedThrough) return "This bill is in a locked month. Use Return, then make a new bill. (The owner can unlock the month in Reports, Month Lock.)";
  if (b.hasReturn) return "This bill already has a return, so it can't be corrected. Use Return for the other items, then make a new bill.";
  if (b.writtenOff !== 0) return "The balance of this bill was written off, so it can't be corrected.";
  if (b.oldStyle) return "This is an old bill with GST added on top. It can't be corrected here. Use Return, then make a new bill.";
  return null;
}
