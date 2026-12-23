import { roundMoney } from "./money";

// The GST amount itself is always worked out by the database (_repair_amounts).
// New tickets: prices include GST. Older tickets ("exclusive"): GST is added on top.
export interface RepairAmounts {
  labor_cost: number | string | null;
  actual_cost: number | string | null; // parts total
  discount?: number | string | null;
  tax_amount: number | string | null;
  price_mode?: string | null;
}

export function repairTotals(t: RepairAmounts) {
  const labour = Number(t.labor_cost ?? 0);
  const parts = Number(t.actual_cost ?? 0);
  const discount = Number(t.discount ?? 0);
  const tax = Number(t.tax_amount ?? 0);
  const inclusive = t.price_mode === "inclusive";
  const gross = labour + parts;
  const net = gross - discount;
  return { labour, parts, gross, discount, tax, inclusive, total: roundMoney(inclusive ? net : net + tax) };
}

// The price to start with when a part is picked: the product's selling price (which includes
// GST). On an old ticket GST is added on top later, so it is taken out first.
export function startingPartPrice(sellingPrice: number, inclusive: boolean, taxPercent: number): number {
  const price = Number(sellingPrice) || 0;
  return inclusive ? price : Math.round((price * 100 * 100) / (100 + taxPercent)) / 100;
}
