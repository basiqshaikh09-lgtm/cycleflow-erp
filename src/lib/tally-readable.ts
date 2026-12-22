import type { TallyBuild, TallyVoucher } from "./tally-export";

// A person-readable view of exactly what the Tally files contain, built from the same
// vouchers, so what the shop or the accountant checks is what Tally receives.
// Pure functions only, so they are unit tested.

export interface ReadableVoucherRow {
  date: string; // DD-MM-YYYY
  type: string;
  number: string;
  party: string;
  amount: number; // rupees: the voucher's total (its debit side)
  debit: string; // e.g. "Cash 13,000.00"
  credit: string; // e.g. "Sales GST 18% 11,017.00; Output CGST 991.50; Output SGST 991.50"
  bill: string; // bill-wise reference sent to Tally, if any
  narration: string;
}

export interface ReadableLineRow {
  date: string;
  type: string;
  number: string;
  ledger: string;
  debit: number | null;
  credit: number | null;
  bill: string;
}

export function readableDate(tallyDate: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(tallyDate);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : tallyDate;
}

function rupees(paise: number): number {
  return Math.round(paise) / 100;
}

function money(paise: number): string {
  return rupees(Math.abs(paise)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function billText(v: TallyVoucher): string {
  const bills = v.entries.filter((e) => e.bill).map((e) => `${e.bill!.type} ${e.bill!.name}`);
  return Array.from(new Set(bills)).join("; ");
}

export function readableVoucherRows(built: Pick<TallyBuild, "vouchers">): ReadableVoucherRow[] {
  return built.vouchers.map((v) => {
    const debits = v.entries.filter((e) => e.amount < 0);
    const credits = v.entries.filter((e) => e.amount > 0);
    return {
      date: readableDate(v.date),
      type: v.type,
      number: v.number,
      party: v.partyLedger,
      amount: rupees(debits.reduce((s, e) => s - e.amount, 0)),
      debit: debits.map((e) => `${e.ledger} ${money(e.amount)}`).join("; "),
      credit: credits.map((e) => `${e.ledger} ${money(e.amount)}`).join("; "),
      bill: billText(v),
      narration: v.narration,
    };
  });
}

export function readableLineRows(built: Pick<TallyBuild, "vouchers">): ReadableLineRow[] {
  const rows: ReadableLineRow[] = [];
  for (const v of built.vouchers) {
    for (const e of v.entries) {
      rows.push({
        date: readableDate(v.date),
        type: v.type,
        number: v.number,
        ledger: e.ledger,
        debit: e.amount < 0 ? rupees(-e.amount) : null,
        credit: e.amount > 0 ? rupees(e.amount) : null,
        bill: e.bill ? `${e.bill.type} ${e.bill.name}` : "",
      });
    }
  }
  return rows;
}
