export const GST_RATES = [0, 5, 18, 40] as const;

// Round to the nearest whole unit, halves away from zero (123.5 -> 124).
export function roundMoney(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const rounded = Math.round(Math.abs(n) + 1e-9);
  return n < 0 && rounded !== 0 ? -rounded : rounded;
}

export function formatMoney(value: number | string | null | undefined): string {
  const n = roundMoney(Number(value ?? 0));
  const text = Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return `${n < 0 ? "-" : ""}₹${text}`;
}

export function formatNumber(value: number | string | null | undefined): string {
  const n = roundMoney(Number(value ?? 0));
  const text = Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return `${n < 0 ? "-" : ""}${text}`;
}

// GST on one line, rounded to a whole rupee. Mirrors complete_sale / complete_purchase.
export function computeLineGst(taxableAmount: number, ratePercent: number): number {
  return roundMoney((taxableAmount * ratePercent) / 100);
}

// Whole-rupee CGST/SGST split. On an odd amount SGST is Re 1 higher.
export function splitGst(totalTax: number): { cgst: number; sgst: number } {
  const tax = roundMoney(totalTax);
  const cgst = Math.floor(tax / 2);
  return { cgst, sgst: tax - cgst };
}

export interface BillLine {
  amount: number; // quantity x unit price, before GST
  gstRate: number;
}

// Mirrors the database: discount is shared across lines in proportion to their
// amount, GST is rounded per line, and only the grand total gets a round-off.
export function computeBillTotals(lines: BillLine[], discountInput: number) {
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const discount = Math.max(0, roundMoney(discountInput || 0));
  let tax = 0;
  for (const l of lines) {
    const share = subtotal > 0 ? discount * (l.amount / subtotal) : 0;
    tax += computeLineGst(l.amount - share, l.gstRate);
  }
  const beforeRound = subtotal - discount + tax;
  const total = roundMoney(beforeRound);
  return {
    subtotal,
    discount,
    tax,
    beforeRound,
    total,
    roundOff: total - beforeRound,
    discountTooHigh: discount > subtotal,
  };
}