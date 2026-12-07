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

// GST added on top of an amount (used for purchase bills), whole rupees.
export function computeLineGst(taxableAmount: number, ratePercent: number): number {
  return roundMoney((taxableAmount * ratePercent) / 100);
}

// CGST/SGST split. New bills always have an even GST amount, so both halves are equal.
// Older bills with an odd amount put the extra rupee on SGST.
export function splitGst(totalTax: number): { cgst: number; sgst: number } {
  const tax = roundMoney(totalTax);
  const cgst = Math.floor(tax / 2);
  return { cgst, sgst: tax - cgst };
}

export interface BillLine {
  amount: number;
  gstRate: number;
}

// PURCHASES: GST is added on top of the supplier's price.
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

export interface InclusiveLine {
  amount: number; // quantity x selling price, GST already included
  gstRate: number;
}

// SALES: selling prices include GST. The discount comes off the whole bill (shared
// across lines in whole rupees), then the GST inside each line is worked out as an
// even whole number so CGST and SGST are equal. Mirrors complete_sale in the database.
export function computeInclusiveTotals(lines: InclusiveLine[], discountInput: number) {
  const gross = lines.reduce((sum, l) => sum + l.amount, 0);
  const discount = Math.max(0, roundMoney(discountInput || 0));
  let allocated = 0;
  let tax = 0;
  let taxable = 0;

  lines.forEach((l, i) => {
    const share =
      i === lines.length - 1
        ? discount - allocated
        : roundMoney(gross > 0 ? (discount * l.amount) / gross : 0);
    allocated += share;
    const net = l.amount - share;
    const lineTax = 2 * roundMoney((Math.max(net, 0) * l.gstRate) / (100 + l.gstRate) / 2);
    tax += lineTax;
    taxable += net - lineTax;
  });

  const exact = gross - discount;
  const total = roundMoney(exact);
  return {
    gross,
    discount,
    net: exact,
    tax,
    taxable,
    total,
    roundOff: total - exact,
    discountTooHigh: discount > gross,
  };
}