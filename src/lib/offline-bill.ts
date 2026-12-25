// A bill made without internet: what is kept on the computer, and what is sent to the database.
import { roundMoney } from "@/lib/money";

export interface OfflineItem { product_id: string; name: string; quantity: number; unit_price: number }

export interface OfflineBill {
  id: string; // also the sale's idempotency key: the same bill is never saved twice
  orgId: string;
  slipNo: string;
  madeAt: string;
  madeBy: string | null;
  customerId: string | null;
  customerName: string | null;
  newCustomer: { name: string; phone: string } | null;
  phone: string; // WhatsApp number for sending the bill later
  items: OfflineItem[];
  gross: number;
  discount: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  split: { method: string; amount: number } | null;
  shop: { name: string; address: string | null; phone: string | null };
  problem?: string | null; // why the last upload did not work
}

export function paidOf(b: Pick<OfflineBill, "amountPaid" | "split">): number {
  return roundMoney(b.amountPaid) + (b.split ? roundMoney(b.split.amount) : 0);
}

export function dueOf(b: Pick<OfflineBill, "amountPaid" | "split" | "total">): number {
  return Math.max(b.total - paidOf(b), 0);
}

// what upload_offline_bill in the database expects
export function toUpload(b: OfflineBill) {
  return {
    id: b.id,
    slip_no: b.slipNo,
    made_at: b.madeAt,
    made_by_name: b.madeBy,
    customer_id: b.customerId,
    customer_name: b.customerName,
    new_customer: b.newCustomer,
    items: b.items.map((i) => ({ product_id: i.product_id, name: i.name, quantity: i.quantity, unit_price: i.unit_price })),
    discount: b.discount,
    total: b.total,
    payment_method: b.paymentMethod,
    amount_paid: b.amountPaid,
    split: b.split,
  };
}

// Before saving a bill offline. Returns the problem, or null when it is fine.
export function offlineProblem(b: Pick<OfflineBill, "amountPaid" | "split" | "total" | "customerId" | "newCustomer">): string | null {
  if (dueOf(b) > 0 && !b.customerId && !(b.newCustomer && b.newCustomer.name.trim() && b.newCustomer.phone)) {
    return "Without internet, a bill that is not fully paid needs a customer. Choose one, or type the name and mobile number.";
  }
  return null;
}

// Items sold on bills that are still waiting: the saved stock numbers do not know about them yet.
export function waitingQuantities(bills: Pick<OfflineBill, "items">[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of bills) for (const i of b.items) m.set(i.product_id, (m.get(i.product_id) ?? 0) + i.quantity);
  return m;
}

export function waitingDue(bills: OfflineBill[], customerId: string): number {
  return bills.filter((b) => b.customerId === customerId).reduce((s, b) => s + dueOf(b), 0);
}

// Letters and numbers that can't be mixed up when read aloud (no 0/O, 1/I/L).
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function deviceCode(random: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n): string {
  return Array.from({ length: 3 }, () => LETTERS[random(LETTERS.length)]).join("");
}

export function slipNumber(code: string, n: number): string {
  return `T-${code}-${n}`;
}

// The saved reason, in simple words.
export function problemText(problem: string | null | undefined): string {
  const p = problem ?? "";
  if (p.includes("insufficient_stock")) return "Not enough stock. Correct the stock first, then press Try again.";
  if (p.includes("offline_total")) return "The total on the slip is different from the total of the items.";
  if (p.includes("offline_no_customer")) return "It is not fully paid and has no customer.";
  if (p.includes("overpayment")) return "The amount paid is more than the bill.";
  if (p.includes("month_locked")) return "That month is locked.";
  return `It could not be saved. (${p.slice(0, 120) || "unknown reason"})`;
}
