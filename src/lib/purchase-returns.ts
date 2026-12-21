import { roundMoney } from "./money";

// Preview of a return to a supplier (debit note). The database works out the real
// amounts in create_debit_note (2026-12-17-purchase-returns.sql); this mirrors it so the
// screen shows the same figures before saving.

export interface PurchaseReturnLine {
  product_id: string;
  name: string;
  sku: string;
  bought: number;
  returned: number;
  gross: number; // what the shop pays for all of this product on the bill: after discount, with GST and round-off
  tax: number; // GST on all of this product on the bill
}

export interface BillForReturn {
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  total: number | string;
}

export interface BillItemForReturn {
  product_id: string;
  quantity: number;
  total: number | string; // quantity x cost, before discount and GST
  tax_amount?: number | string | null;
  products?: { name?: string | null; sku?: string | null } | null;
}

export function buildPurchaseReturnLines(
  bill: BillForReturn,
  items: BillItemForReturn[],
  returnedByProduct: Record<string, number>
): PurchaseReturnLine[] {
  const subtotal = Number(bill.subtotal) || 0;
  const discount = Number(bill.discount) || 0;
  const tax = Number(bill.tax) || 0;
  const total = Number(bill.total) || 0;
  const afterDiscount = subtotal > 0 ? (subtotal - discount) / subtotal : 1;
  const base = subtotal - discount + tax;
  const factor = base > 0 ? total / base : 1;

  const byProduct = new Map<string, { item: BillItemForReturn; qty: number; lineTotal: number; tax: number }>();
  for (const item of items) {
    const prev = byProduct.get(item.product_id);
    if (prev) {
      prev.qty += Number(item.quantity) || 0;
      prev.lineTotal += Number(item.total) || 0;
      prev.tax += Number(item.tax_amount ?? 0) || 0;
    } else {
      byProduct.set(item.product_id, { item, qty: Number(item.quantity) || 0, lineTotal: Number(item.total) || 0, tax: Number(item.tax_amount ?? 0) || 0 });
    }
  }

  return Array.from(byProduct.values()).map(({ item, qty, lineTotal, tax: lineTax }) => ({
    product_id: item.product_id,
    name: item.products?.name ?? "Product",
    sku: item.products?.sku ?? "",
    bought: qty,
    returned: returnedByProduct[item.product_id] ?? 0,
    gross: (lineTotal * afterDiscount + lineTax) * factor,
    tax: lineTax,
  }));
}

export function maxPurchaseReturnable(line: PurchaseReturnLine): number {
  return Math.max(line.bought - line.returned, 0);
}

function share(amount: number, line: PurchaseReturnLine, qty: number): number {
  return roundMoney((amount * (line.returned + qty)) / line.bought) - roundMoney((amount * line.returned) / line.bought);
}

// Value of returning `quantity` more of this product: { total, tax }, whole rupees.
export function purchaseReturnValue(line: PurchaseReturnLine, quantity: number): { total: number; tax: number } {
  if (quantity <= 0 || line.bought <= 0) return { total: 0, tax: 0 };
  const qty = Math.min(Math.round(quantity), maxPurchaseReturnable(line));
  if (qty <= 0) return { total: 0, tax: 0 };
  const total = share(line.gross, line, qty);
  const tax = Math.min(Math.max(share(line.tax, line, qty), 0), Math.max(total, 0));
  return { total, tax };
}
