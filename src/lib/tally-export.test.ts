import { describe, it, expect } from "vitest";
import {
  buildTally,
  generateTallySalesXML,
  escapeXml,
  formatAmount,
  tallyDate,
  tallyPresets,
  parseRange,
  payLedger,
  type TallyData,
  type TallyVoucher,
} from "./tally-export";

const empty: TallyData = { org: { name: "Test Shop" }, from: "2026-12-01", to: "2026-12-31", sales: [], returns: [], receipts: [], writeoffs: [], purchases: [], payments: [], expenses: [], parties: [] };
const data = (over: Partial<TallyData>): TallyData => ({ ...empty, ...over });
const sumOf = (v: TallyVoucher) => v.entries.reduce((s, e) => s + e.amount, 0);

// pulls the signed amounts of a voucher's ledger entries out of the XML text itself
function xmlSums(xml: string): number[] {
  const out: number[] = [];
  for (const block of xml.match(/<VOUCHER [\s\S]*?<\/VOUCHER>/g) ?? []) {
    let total = 0;
    for (const entry of block.match(/<LEDGERENTRIES\.LIST>[\s\S]*?<\/LEDGERENTRIES\.LIST>/g) ?? []) {
      const m = /<ISDEEMEDPOSITIVE>(Yes|No)<\/ISDEEMEDPOSITIVE>(?:<ISPARTYLEDGER>Yes<\/ISPARTYLEDGER>)?<AMOUNT>(-?\d+\.\d{2})<\/AMOUNT>/.exec(entry);
      if (!m) throw new Error("bad entry " + entry);
      const amount = Math.round(Number(m[2]) * 100);
      expect(m[1] === "Yes").toBe(amount < 0); // debit <=> negative
      total += amount;
    }
    out.push(total);
  }
  return out;
}

const sale = (over: Partial<TallyData["sales"][number]> = {}) => ({
  id: "s1000000-0000-4000-8000-000000000001", number: "INV-202612-00001", date: "2026-12-05", party_id: null, inter_state: false,
  total: 1180, round_off: 0, paid: 1180, method: "cash",
  lines: [{ rate: 18, taxable: 1000, tax: 180 }], ...over,
});

describe("small helpers", () => {
  it("formats amounts with two decimals and no stray minus on zero", () => {
    expect(formatAmount(123456)).toBe("1234.56");
    expect(formatAmount(-5)).toBe("-0.05");
    expect(formatAmount(0)).toBe("0.00");
    expect(formatAmount(-0)).toBe("0.00");
  });
  it("escapes XML characters and removes control characters", () => {
    expect(escapeXml('R&D <Cycles> "A" \'B\'')).toBe("R&amp;D &lt;Cycles&gt; &quot;A&quot; &apos;B&apos;");
    expect(escapeXml("a\u0000b\u0008c\u000Bd")).toBe("abcd");
    expect(escapeXml("  many   spaces \n here ")).toBe("many spaces here");
  });
  it("turns dates into Tally dates and rejects bad ones", () => {
    expect(tallyDate("2026-12-05")).toBe("20261205");
    expect(tallyDate("garbage")).toBeNull();
  });
  it("sends cash to Cash and everything else to the bank", () => {
    expect(payLedger("cash")).toBe("Cash");
    expect(payLedger(null)).toBe("Cash");
    expect(payLedger("credit")).toBe("Cash");
    expect(payLedger("UPI")).toBe("Bank Account");
    expect(payLedger("card")).toBe("Bank Account");
  });
  it("works out period presets in India's financial year", () => {
    const p = tallyPresets("2026-12-13");
    expect(p.thisMonth).toEqual({ from: "2026-12-01", to: "2026-12-13" });
    expect(p.lastMonth).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(p.thisFinancialYear).toEqual({ from: "2026-04-01", to: "2026-12-13" });
    expect(tallyPresets("2027-01-05").lastMonth).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(tallyPresets("2027-02-10").thisFinancialYear.from).toBe("2026-04-01");
    expect(tallyPresets("2024-03-10").lastMonth).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  });
  it("accepts only real dates in order and at most about a year", () => {
    expect(parseRange("2026-12-01", "2026-12-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(parseRange("2026-12-31", "2026-12-01")).toBeNull();
    expect(parseRange("2026-02-30", "2026-03-01")).toBeNull();
    expect(parseRange("2026-12-01", null)).toBeNull();
    expect(parseRange("2025-01-01", "2026-12-31")).toBeNull();
  });
});

describe("sales vouchers", () => {
  it("writes a balanced cash sale with the GST split in two", () => {
    const b = buildTally(data({ sales: [sale()] }));
    expect(b.warnings).toEqual([]);
    expect(b.vouchers).toHaveLength(1);
    const v = b.vouchers[0];
    expect(sumOf(v)).toBe(0);
    expect(v.entries.map((e) => [e.ledger, e.amount])).toEqual([
      ["Cash", -118000], ["Sales GST 18%", 100000], ["Output CGST", 9000], ["Output SGST", 9000],
    ]);
    expect(v.partyLedger).toBe("Cash");
    expect(b.ledgers.map((l) => l.name).sort()).toEqual(["Output CGST", "Output SGST", "Sales GST 18%"]);
  });
  it("uses IGST between states", () => {
    const b = buildTally(data({ sales: [sale({ inter_state: true })] }));
    expect(b.vouchers[0].entries.map((e) => e.ledger)).toContain("Output IGST");
    expect(b.vouchers[0].entries.map((e) => e.ledger)).not.toContain("Output CGST");
  });
  it("makes one sales ledger per GST rate", () => {
    const b = buildTally(data({ sales: [sale({ total: 2230, lines: [{ rate: 5, taxable: 1000, tax: 50 }, { rate: 18, taxable: 1000, tax: 180 }] })] }));
    expect(b.warnings).toEqual([]);
    const names = b.vouchers[0].entries.map((e) => e.ledger);
    expect(names).toContain("Sales GST 5%");
    expect(names).toContain("Sales GST 18%");
    expect(sumOf(b.vouchers[0])).toBe(0);
  });
  it("puts the unpaid part on the customer with a bill reference, the paid part on cash", () => {
    const b = buildTally(data({
      parties: [{ id: "c1", kind: "customer", name: "Ramesh", rank: 1 }],
      sales: [sale({ party_id: "c1", paid: 500 })],
    }));
    const v = b.vouchers[0];
    expect(v.partyLedger).toBe("Ramesh");
    expect(v.entries.find((e) => e.ledger === "Cash")?.amount).toBe(-50000);
    const party = v.entries.find((e) => e.ledger === "Ramesh");
    expect(party?.amount).toBe(-68000);
    expect(party?.bill).toEqual({ name: "INV-202612-00001", type: "New Ref" });
    expect(b.ledgers.find((l) => l.name === "Ramesh")).toEqual({ name: "Ramesh", parent: "Sundry Debtors", billwise: true });
  });
  it("sends UPI money to the bank ledger", () => {
    const b = buildTally(data({ sales: [sale({ method: "upi" })] }));
    expect(b.vouchers[0].entries[0].ledger).toBe("Bank Account");
    expect(b.ledgers.find((l) => l.name === "Bank Account")?.parent).toBe("Bank Accounts");
  });
  it("puts a small rounding difference on the Round Off ledger", () => {
    const b = buildTally(data({ sales: [sale({ total: 1000, round_off: 0.4, paid: 1000, lines: [{ rate: 18, taxable: 847.46, tax: 152.14 }] })] }));
    expect(b.warnings).toEqual([]);
    expect(b.vouchers[0].entries.find((e) => e.ledger === "Round Off")?.amount).toBe(40);
    expect(sumOf(b.vouchers[0])).toBe(0);
  });
  it("leaves out a bill that does not add up instead of sending a wrong entry", () => {
    const b = buildTally(data({ sales: [sale({ lines: [{ rate: 18, taxable: 500, tax: 90 }] })] }));
    expect(b.vouchers).toHaveLength(0);
    expect(b.warnings[0]).toMatch(/INV-202612-00001.*left out/);
  });
  it("leaves out a bill whose rounding does not match its own round-off figure", () => {
    const b = buildTally(data({ sales: [sale({ round_off: 0, lines: [{ rate: 18, taxable: 999.5, tax: 180 }] })] }));
    expect(b.vouchers).toHaveLength(0);
    expect(b.warnings).toHaveLength(1);
  });
  it("leaves out a bill with a bad date", () => {
    const b = buildTally(data({ sales: [sale({ date: "oops" })] }));
    expect(b.vouchers).toHaveLength(0);
    expect(b.warnings[0]).toMatch(/date/);
  });
});

describe("returns, receipts, write-offs", () => {
  const parties = [{ id: "c1", kind: "customer" as const, name: "Ramesh", rank: 1 }];
  it("writes a credit note that reverses sales and GST and settles cash and the customer", () => {
    const b = buildTally(data({ parties, returns: [{ id: "r1000000-0000-4000-8000-000000000001", number: "CN-202612-00001", date: "2026-12-06", party_id: "c1", invoice_number: "INV-202612-00001", inter_state: false, total: 590, tax: 90, cash: 100 }] }));
    expect(b.warnings).toEqual([]);
    const v = b.vouchers[0];
    expect(v.type).toBe("Credit Note");
    expect(sumOf(v)).toBe(0);
    expect(v.entries.map((e) => [e.ledger, e.amount])).toEqual([
      ["Sales Returns", -50000], ["Output CGST", -4500], ["Output SGST", -4500], ["Ramesh", 49000], ["Cash", 10000],
    ]);
    expect(v.entries.find((e) => e.ledger === "Ramesh")?.bill).toEqual({ name: "INV-202612-00001", type: "Agst Ref" });
  });
  it("refunds a walk-in return fully in cash", () => {
    const b = buildTally(data({ returns: [{ id: "r2000000-0000-4000-8000-000000000001", number: "CN-2", date: "2026-12-06", party_id: null, invoice_number: "INV-9", inter_state: false, total: 118, tax: 18, cash: 118 }] }));
    expect(b.vouchers[0].partyLedger).toBe("Cash");
    expect(sumOf(b.vouchers[0])).toBe(0);
  });
  it("writes a receipt against the invoice", () => {
    const b = buildTally(data({ parties, receipts: [{ id: "abcdef12-0000-4000-8000-000000000001", date: "2026-12-07", party_id: "c1", invoice_number: "INV-1", amount: 300, method: "upi" }] }));
    const v = b.vouchers[0];
    expect(v.type).toBe("Receipt");
    expect(v.number).toBe("RCT-abcdef12");
    expect(v.entries).toEqual([{ ledger: "Bank Account", amount: -30000 }, { ledger: "Ramesh", amount: 30000, bill: { name: "INV-1", type: "Agst Ref" } }]);
  });
  it("writes a write-off as a journal with the GST part reversed", () => {
    const b = buildTally(data({ parties, writeoffs: [{ id: "w1", date: "2026-12-08", party_id: "c1", invoice_number: "INV-1", inter_state: false, amount: 180, gst: 27 }] }));
    const v = b.vouchers[0];
    expect(v.type).toBe("Journal");
    expect(sumOf(v)).toBe(0);
    expect(v.entries.map((e) => [e.ledger, e.amount])).toEqual([["Sales Write-off", -15300], ["Output CGST", -1350], ["Output SGST", -1350], ["Ramesh", 18000]]);
  });
  it("writes money given back on a corrected bill as a payment to the customer", () => {
    const b = buildTally(data({ parties: [{ id: "c1", kind: "customer" as const, name: "Ramesh", rank: 1 }], receipts: [{ id: "abcdef12-0000-4000-8000-000000000001", date: "2026-12-07", party_id: "c1", invoice_number: "INV-1", amount: -464, method: "cash" }] }));
    expect(b.warnings).toEqual([]);
    const v = b.vouchers[0];
    expect(v.type).toBe("Payment");
    expect(sumOf(v)).toBe(0);
    expect(v.entries.map((e) => [e.ledger, e.amount])).toEqual([["Ramesh", -46400], ["Cash", 46400]]);
    expect(v.entries[0].bill).toEqual({ name: "INV-1", type: "Agst Ref" });
  });
  it("leaves out nonsense amounts", () => {
    const b = buildTally(data({
      returns: [{ id: "r3", number: "CN-3", date: "2026-12-06", party_id: null, invoice_number: "INV-9", inter_state: false, total: 100, tax: 150, cash: 0 }],
      receipts: [{ id: "x3", date: "2026-12-07", party_id: null, invoice_number: "INV-1", amount: 0, method: "cash" }],
      writeoffs: [{ id: "w3", date: "2026-12-08", party_id: null, invoice_number: "INV-1", inter_state: false, amount: 10, gst: 20 }],
    }));
    expect(b.vouchers).toHaveLength(0);
    expect(b.warnings).toHaveLength(3);
  });
});

describe("purchases, supplier payments, expenses", () => {
  const parties = [{ id: "s1", kind: "supplier" as const, name: "Hero Dealer", rank: 1 }];
  it("writes a purchase with input GST, a bill reference and the supplier's own invoice number", () => {
    const b = buildTally(data({ parties, purchases: [{ id: "p1000000-0000-4000-8000-000000000001", number: "PUR-202612-00001", date: "2026-12-03", reference: "HD/99", party_id: "s1", inter_state: false, total: 1180, round_off: 0, paid: 200, method: "bank", lines: [{ rate: 18, taxable: 1000, tax: 180 }] }] }));
    expect(b.warnings).toEqual([]);
    const v = b.vouchers[0];
    expect(v.reference).toBe("HD/99");
    expect(sumOf(v)).toBe(0);
    expect(v.entries.find((e) => e.ledger === "Hero Dealer")).toEqual({ ledger: "Hero Dealer", amount: 98000, bill: { name: "PUR-202612-00001", type: "New Ref" } });
    expect(v.entries.find((e) => e.ledger === "Purchase GST 18%")?.amount).toBe(-100000);
    expect(v.entries.find((e) => e.ledger === "Input CGST")?.amount).toBe(-9000);
    expect(b.ledgers.find((l) => l.name === "Hero Dealer")?.parent).toBe("Sundry Creditors");
    expect(b.ledgers.find((l) => l.name === "Purchase GST 18%")?.parent).toBe("Purchase Accounts");
    expect(b.vouchersXml).toContain("<REFERENCE>HD/99</REFERENCE>");
  });
  it("takes a purchase's rounding from its own figure", () => {
    const b = buildTally(data({ parties, purchases: [{ id: "p2", number: "PUR-2", date: "2026-12-03", reference: null, party_id: "s1", inter_state: false, total: 1000, round_off: -0.2, paid: 0, method: null, lines: [{ rate: 18, taxable: 847.46, tax: 152.74 }] }] }));
    expect(b.warnings).toEqual([]);
    expect(b.vouchers[0].entries.find((e) => e.ledger === "Round Off")?.amount).toBe(20); // credit: we owe 0.20 less than the bill adds up to
    expect(sumOf(b.vouchers[0])).toBe(0);
  });
  it("writes a supplier payment and an expense", () => {
    const b = buildTally(data({
      parties,
      payments: [{ id: "ffffffff-0000-4000-8000-000000000001", date: "2026-12-09", party_id: "s1", invoice_number: "PUR-1", amount: 500, method: "cash" }],
      expenses: [{ id: "eeeeeeee-0000-4000-8000-000000000001", date: "2026-12-09", category: "Rent", amount: 1200 }],
    }));
    expect(b.warnings).toEqual([]);
    const pay = b.vouchers.find((v) => v.number.startsWith("PAY-"))!;
    expect(pay.entries).toEqual([{ ledger: "Hero Dealer", amount: -50000, bill: { name: "PUR-1", type: "Agst Ref" } }, { ledger: "Cash", amount: 50000 }]);
    const exp = b.vouchers.find((v) => v.number.startsWith("EXP-"))!;
    expect(exp.entries).toEqual([{ ledger: "Rent", amount: -120000 }, { ledger: "Cash", amount: 120000 }]);
    expect(b.ledgers.find((l) => l.name === "Rent")?.parent).toBe("Indirect Expenses");
    expect(b.summary.expenses).toEqual({ count: 1, amount: 1200 });
    expect(b.summary.payments).toEqual({ count: 1, amount: 500 });
  });
});

describe("ledger names", () => {
  it("keeps two customers with the same name apart", () => {
    const b = buildTally(data({
      parties: [{ id: "a", kind: "customer", name: "Ramesh", rank: 1 }, { id: "b", kind: "customer", name: "ramesh ", rank: 2 }],
      sales: [sale({ party_id: "a", paid: 0, number: "INV-A" }), sale({ party_id: "b", paid: 0, number: "INV-B", id: "s2" })],
    }));
    const names = b.ledgers.map((l) => l.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(b.vouchers.find((v) => v.number === "INV-A")?.partyLedger).toBe("Ramesh");
    expect(b.vouchers.find((v) => v.number === "INV-B")?.partyLedger).toBe("ramesh (2)");
  });
  it("keeps a supplier apart from a customer with the same name", () => {
    const b = buildTally(data({
      parties: [{ id: "a", kind: "customer", name: "Suresh", rank: 1 }, { id: "b", kind: "supplier", name: "Suresh", rank: 2 }],
      sales: [sale({ party_id: "a", paid: 0 })],
      purchases: [{ id: "p", number: "PUR-1", date: "2026-12-03", reference: null, party_id: "b", inter_state: false, total: 1180, round_off: 0, paid: 0, method: null, lines: [{ rate: 18, taxable: 1000, tax: 180 }] }],
    }));
    const buyer = b.vouchers.find((v) => v.type === "Sales")!.partyLedger;
    const seller = b.vouchers.find((v) => v.type === "Purchase")!.partyLedger;
    expect(buyer).not.toBe(seller);
    expect(b.ledgers.find((l) => l.name === seller)?.parent).toBe("Sundry Creditors");
  });
  it("never lets a party take the name of a built-in ledger", () => {
    const b = buildTally(data({
      parties: [{ id: "a", kind: "customer", name: "Cash", rank: 1 }, { id: "b", kind: "customer", name: "Output CGST", rank: 1 }],
      sales: [sale({ party_id: "a", paid: 0 })],
    }));
    const party = b.vouchers[0].partyLedger;
    expect(party).not.toBe("Cash");
    expect(party.toLowerCase()).not.toBe("output cgst");
  });
  it("keeps an expense category apart from a customer with the same name", () => {
    const b = buildTally(data({
      parties: [{ id: "a", kind: "customer", name: "Rent", rank: 1 }],
      sales: [sale({ party_id: "a", paid: 0 })],
      expenses: [{ id: "eeeeeeee-0000-4000-8000-000000000002", date: "2026-12-09", category: "Rent", amount: 10 }],
    }));
    const names = b.ledgers.map((l) => l.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("rent (expense)");
  });
  it("uses the walk-in ledger when a sale has dues but no customer", () => {
    const b = buildTally(data({ sales: [sale({ paid: 0 })] }));
    expect(b.vouchers[0].partyLedger).toBe("Walk-in Customers");
    expect(b.ledgers.find((l) => l.name === "Walk-in Customers")).toEqual({ name: "Walk-in Customers", parent: "Sundry Debtors", billwise: true });
  });
});

describe("the files", () => {
  const full = data({
    parties: [{ id: "c1", kind: "customer", name: 'R&D <Cycles> "Co"', rank: 1 }],
    sales: [sale({ party_id: "c1", paid: 180 }), sale({ id: "s2", number: "INV-2", date: "2026-12-04", method: "upi" })],
    returns: [{ id: "r4000000-0000-4000-8000-000000000001", number: "CN-1", date: "2026-12-06", party_id: "c1", invoice_number: "INV-202612-00001", inter_state: false, total: 118, tax: 18, cash: 0 }],
  });
  it("writes ledgers first-class: right envelope, one TALLYMESSAGE per ledger, escaped", () => {
    const x = buildTally(full).ledgersXml;
    expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(x).toContain("<TALLYREQUEST>Import Data</TALLYREQUEST>");
    expect(x).toContain("<REPORTNAME>All Masters</REPORTNAME>");
    expect(x).toContain("<NAME>R&amp;D &lt;Cycles&gt; &quot;Co&quot;</NAME>");
    expect(x).toContain("<ISBILLWISEON>Yes</ISBILLWISEON>");
    expect((x.match(/<LEDGER /g) ?? []).length).toBe(buildTally(full).ledgers.length);
    expect(x).not.toContain("<NAME>Cash</NAME>");
  });
  it("writes vouchers with the official import envelope and balanced signed amounts", () => {
    const b = buildTally(full);
    const x = b.vouchersXml;
    expect(x).toContain("<TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID>");
    expect(x).toContain('<VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View">');
    expect(x).toContain("<DATE>20261205</DATE>");
    expect(x).toContain("<BILLTYPE>New Ref</BILLTYPE>");
    expect(x).toContain("<BILLTYPE>Agst Ref</BILLTYPE>");
    expect(x).not.toMatch(/R&D/);
    const sums = xmlSums(x);
    expect(sums).toHaveLength(b.vouchers.length);
    expect(sums.every((s) => s === 0)).toBe(true);
  });
  it("orders vouchers by date, with sales before returns before receipts on the same day", () => {
    const b = buildTally(full);
    const keys = b.vouchers.map((v) => `${v.date}-${v.order}`);
    expect(keys).toEqual([...keys].sort());
  });
  it("summarises counts and amounts", () => {
    const b = buildTally(full);
    expect(b.summary.sales).toEqual({ count: 2, amount: 2360 });
    expect(b.summary.returns).toEqual({ count: 1, amount: 118 });
  });
  it("builds empty, valid files when there is nothing in the period", () => {
    const b = buildTally(empty);
    expect(b.vouchers).toEqual([]);
    expect(b.ledgersXml).toContain("<ENVELOPE>");
    expect(b.vouchersXml).toContain("</ENVELOPE>");
  });
});

describe("tiny write-offs", () => {
  it("skips a write-off smaller than one paisa without a warning", () => {
    const b = buildTally(data({ writeoffs: [{ id: "w1", date: "2026-12-07", party_id: null, invoice_number: "INV-202608-00008", inter_state: false, amount: 0.0046, gst: 0 }] }));
    expect(b.vouchers).toEqual([]);
    expect(b.warnings).toEqual([]);
  });
  it("still warns about a write-off with impossible amounts", () => {
    const b = buildTally(data({ writeoffs: [{ id: "w2", date: "2026-12-07", party_id: null, invoice_number: "INV-X", inter_state: false, amount: 10, gst: 50 }] }));
    expect(b.warnings[0]).toContain("INV-X");
  });
});

describe("returns to suppliers (debit notes)", () => {
  const sup = { id: "sup1", kind: "supplier" as const, name: "Hero Parts", rank: 1 };
  const dnote = (over = {}) => ({ id: "d1", number: "DN-202612-00001", date: "2026-12-10", party_id: "sup1", purchase_number: "PUR-202612-00003", inter_state: false, total: 354, tax: 54, cash: 0, ...over });
  it("unpaid bill: supplier debited against the bill, Purchase Returns and input GST credited", () => {
    const b = buildTally(data({ parties: [sup], debitnotes: [dnote()] }));
    expect(b.warnings).toEqual([]);
    const v = b.vouchers[0];
    expect(v.type).toBe("Debit Note");
    expect(sumOf(v)).toBe(0);
    expect(v.entries).toContainEqual({ ledger: "Hero Parts", amount: -35400, bill: { name: "PUR-202612-00003", type: "Agst Ref" } });
    expect(v.entries).toContainEqual({ ledger: "Purchase Returns", amount: 30000 });
    expect(v.entries).toContainEqual({ ledger: "Input CGST", amount: 2700 });
    expect(v.entries).toContainEqual({ ledger: "Input SGST", amount: 2700 });
    expect(b.ledgers.find((l) => l.name === "Purchase Returns")?.parent).toBe("Purchase Accounts");
    expect(b.summary.debitnotes).toEqual({ count: 1, amount: 354 });
  });
  it("paid bill: the money comes back as cash; other-state uses IGST", () => {
    const b = buildTally(data({ parties: [sup], debitnotes: [dnote({ cash: 354, inter_state: true })] }));
    const v = b.vouchers[0];
    expect(sumOf(v)).toBe(0);
    expect(v.entries).toContainEqual({ ledger: "Cash", amount: -35400 });
    expect(v.entries).toContainEqual({ ledger: "Input IGST", amount: 5400 });
    expect(v.entries.some((e) => e.ledger === "Hero Parts")).toBe(false);
    expect(xmlSums(b.vouchersXml)).toEqual([0]);
  });
  it("leaves out a debit note whose amounts do not make sense", () => {
    const b = buildTally(data({ parties: [sup], debitnotes: [dnote({ tax: 400 })] }));
    expect(b.vouchers).toEqual([]);
    expect(b.warnings[0]).toContain("DN-202612-00001");
  });
  it("older data without debit notes still works", () => {
    const b = buildTally(empty);
    expect(b.summary.debitnotes).toEqual({ count: 0, amount: 0 });
  });
});

describe("generateTallySalesXML (older helper)", () => {
  it("produces valid XML structure", () => {
    const xml = generateTallySalesXML("Test Shop", [{ invoiceNumber: "INV-1", date: "20260815", partyName: "Test Customer", amount: 1000 }]);
    expect(xml).toContain("<?xml version=");
    expect(xml).toContain("<ENVELOPE>");
    expect(xml).toContain("INV-1");
  });
  it("escapes special characters in party names", () => {
    const xml = generateTallySalesXML("Test Shop", [{ invoiceNumber: "INV-2", date: "20260815", partyName: "R&D Cycles", amount: 500 }]);
    expect(xml).toContain("R&amp;D Cycles");
    expect(xml).not.toContain("R&D Cycles<");
  });
});
