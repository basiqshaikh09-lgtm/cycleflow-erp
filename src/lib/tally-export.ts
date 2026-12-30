// Builds the two files TallyPrime imports: 1) ledgers, 2) vouchers.
// Pure functions only (no database, no network), so every rule below is unit tested.
//
// Every amount is worked in whole paise (integers). A voucher is only written if its
// debits and credits match exactly; anything that does not is left out of the file and
// listed in `warnings`, so a wrong entry can never reach Tally silently.

export interface TallyLine { rate: number; taxable: number; tax: number }
export interface TallySale { id: string; number: string; date: string; party_id: string | null; inter_state: boolean; total: number; round_off: number; paid: number; method: string | null; lines: TallyLine[] }
export interface TallyReturn { id: string; number: string; date: string; party_id: string | null; invoice_number: string; inter_state: boolean; total: number; tax: number; cash: number }
export interface TallyReceipt { id: string; date: string; party_id: string | null; invoice_number: string; amount: number; method: string | null }
export interface TallyWriteoff { id: string; date: string; party_id: string | null; invoice_number: string; inter_state: boolean; amount: number; gst: number }
export interface TallyPurchase { id: string; number: string; date: string; reference: string | null; party_id: string | null; inter_state: boolean; total: number; round_off: number; paid: number; method: string | null; lines: TallyLine[] }
export interface TallyDebitNote { id: string; number: string; date: string; party_id: string | null; purchase_number: string; inter_state: boolean; total: number; tax: number; cash: number }
export interface TallyPayment { id: string; date: string; party_id: string | null; invoice_number: string; amount: number; method: string | null }
export interface TallyExpense { id: string; date: string; category: string; amount: number }
export interface TallyParty { id: string; kind: "customer" | "supplier"; name: string; rank: number }

export interface TallyData {
  org: { name: string | null };
  from: string;
  to: string;
  sales: TallySale[];
  returns: TallyReturn[];
  receipts: TallyReceipt[];
  writeoffs: TallyWriteoff[];
  purchases: TallyPurchase[];
  payments: TallyPayment[];
  debitnotes?: TallyDebitNote[]; // returns to suppliers (needs 2026-12-17-purchase-returns.sql)
  expenses: TallyExpense[];
  parties: TallyParty[];
}

export type VoucherType = "Sales" | "Credit Note" | "Receipt" | "Journal" | "Purchase" | "Payment" | "Debit Note";

// amount: paise, credit = positive, debit = negative (the same signs Tally uses in its XML)
export interface TallyEntry { ledger: string; amount: number; bill?: { name: string; type: "New Ref" | "Agst Ref" } }
export interface TallyVoucher {
  type: VoucherType;
  date: string; // YYYYMMDD
  number: string;
  reference?: string;
  partyLedger: string;
  narration: string;
  entries: TallyEntry[];
  order: number;
}
export interface TallyLedger { name: string; parent: string; billwise: boolean }

export interface TallyBuild {
  ledgersXml: string;
  vouchersXml: string;
  vouchers: TallyVoucher[];
  ledgers: TallyLedger[];
  warnings: string[];
  summary: {
    sales: { count: number; amount: number };
    returns: { count: number; amount: number };
    receipts: { count: number; amount: number };
    writeoffs: { count: number; amount: number };
    purchases: { count: number; amount: number };
    payments: { count: number; amount: number };
    debitnotes: { count: number; amount: number };
    expenses: { count: number; amount: number };
    ledgers: number;
  };
}

export const LEDGER = {
  cash: "Cash",
  bank: "Bank Account",
  salesReturns: "Sales Returns",
  purchaseReturns: "Purchase Returns",
  salesWriteOff: "Sales Write-off",
  roundOff: "Round Off",
  walkIn: "Walk-in Customers",
  otherSupplier: "Other Suppliers",
} as const;

const ROUND_OFF_LIMIT = 100; // a rounding line larger than one rupee means something is wrong
const ROUND_OFF_TOLERANCE = 5; // paise of difference allowed against the bill's own round-off figure
const NAME_LIMIT = 90;

export function paise(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function formatAmount(p: number): string {
  const abs = Math.abs(Math.round(p));
  const text = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return p < 0 && abs !== 0 ? `-${text}` : text;
}

// Remove characters that are not allowed in XML, tidy spaces.
export function cleanText(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function escapeXml(value: unknown): string {
  return cleanText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// 2026-12-05 -> 20261205
export function tallyDate(isoDate: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? ""));
  return m ? `${m[1]}${m[2]}${m[3]}` : null;
}

export function payLedger(method: string | null | undefined): string {
  const m = cleanText(method).toLowerCase();
  // same rule as the books (_money_account in the database): cash, or a "credit" bill's
  // part-payment at the counter, is Cash; UPI, card, bank transfer and the rest are Bank
  return m === "" || m === "cash" || m === "credit" ? LEDGER.cash : LEDGER.bank;
}

function rateLabel(rate: number): string {
  return String(Number(rate));
}

// GST split: CGST + SGST (half each) inside the state, IGST between states.
function taxEntries(taxPaise: number, interState: boolean, side: "Output" | "Input", direction: "credit" | "debit"): TallyEntry[] {
  if (taxPaise === 0) return [];
  const sign = direction === "credit" ? 1 : -1;
  if (interState) return [{ ledger: `${side} IGST`, amount: sign * taxPaise }];
  const cgst = Math.floor(taxPaise / 2);
  return [
    { ledger: `${side} CGST`, amount: sign * cgst },
    { ledger: `${side} SGST`, amount: sign * (taxPaise - cgst) },
  ].filter((e) => e.amount !== 0);
}

const sum = (entries: TallyEntry[]) => entries.reduce((s, e) => s + e.amount, 0);

export function tallyPresets(today: string) {
  const [y, m] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const fyStartYear = m >= 4 ? y : y - 1;
  return {
    thisMonth: { from: `${y}-${pad(m)}-01`, to: today },
    lastMonth: { from: `${prevY}-${pad(prevM)}-01`, to: `${prevY}-${pad(prevM)}-${pad(lastDay(prevY, prevM))}` },
    thisFinancialYear: { from: `${fyStartYear}-04-01`, to: today },
  };
}

export function parseRange(from: string | null | undefined, to: string | null | undefined): { from: string; to: string } | null {
  const ok = (v: string | null | undefined) => {
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  };
  if (!ok(from) || !ok(to)) return null;
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  if (b < a || (b - a) / 86400000 > 400) return null;
  return { from: from as string, to: to as string };
}

export function buildTally(data: TallyData): TallyBuild {
  const warnings: string[] = [];
  const vouchers: TallyVoucher[] = [];
  const registry = new Map<string, TallyLedger>();
  const reserved = new Set<string>();

  // ---- ledger names: unique, because Tally treats names as equal ignoring capitals
  const fixed = [
    LEDGER.cash, LEDGER.bank, LEDGER.salesReturns, LEDGER.purchaseReturns, LEDGER.salesWriteOff, LEDGER.roundOff, LEDGER.walkIn, LEDGER.otherSupplier,
    "Output CGST", "Output SGST", "Output IGST", "Input CGST", "Input SGST", "Input IGST", "Primary", "Profit & Loss A/c",
  ];
  for (const f of fixed) reserved.add(f.toLowerCase());
  const taken = new Set(reserved);

  function uniqueName(base: string, extras: string[]): string {
    const root = cleanText(base).slice(0, NAME_LIMIT) || "Ledger";
    const candidates = [root, ...extras.map((x) => `${root} (${x})`)];
    for (const c of candidates) if (!taken.has(c.toLowerCase())) { taken.add(c.toLowerCase()); return c; }
    for (let n = 2; ; n++) {
      const c = `${root} (${n})`;
      if (!taken.has(c.toLowerCase())) { taken.add(c.toLowerCase()); return c; }
    }
  }

  const partyName = new Map<string, string>();
  const partyKind = new Map<string, "customer" | "supplier">();
  const orderedParties = [...(data.parties ?? [])].sort((a, b) =>
    a.kind === b.kind ? a.rank - b.rank || a.name.localeCompare(b.name) || a.id.localeCompare(b.id) : a.kind === "customer" ? -1 : 1
  );
  for (const p of orderedParties) {
    const base = cleanText(p.name) || (p.kind === "customer" ? "Customer" : "Supplier");
    const extras = p.kind === "supplier" ? ["Supplier"] : [];
    const withRank = p.rank > 1 ? `${base.slice(0, NAME_LIMIT - 6)} (${p.rank})` : base;
    partyName.set(p.id, uniqueName(withRank, extras));
    partyKind.set(p.id, p.kind);
  }

  const expenseName = new Map<string, string>();
  function expenseLedger(category: string): string {
    const key = cleanText(category).toLowerCase() || "uncategorized";
    const known = expenseName.get(key);
    if (known) return known;
    const name = uniqueName(cleanText(category) || "Uncategorized", ["Expense"]);
    expenseName.set(key, name);
    return name;
  }

  function customerLedger(id: string | null): string {
    return id && partyName.has(id) ? (partyName.get(id) as string) : LEDGER.walkIn;
  }
  function supplierLedger(id: string | null): string {
    return id && partyName.has(id) ? (partyName.get(id) as string) : LEDGER.otherSupplier;
  }

  function parentOf(ledger: string, ctx: { party?: "customer" | "supplier"; expense?: boolean }): { parent: string; billwise: boolean } {
    if (ledger === LEDGER.bank) return { parent: "Bank Accounts", billwise: false };
    if (ledger === LEDGER.roundOff) return { parent: "Indirect Expenses", billwise: false };
    if (ledger === LEDGER.salesReturns || ledger === LEDGER.salesWriteOff || ledger.startsWith("Sales GST ")) return { parent: "Sales Accounts", billwise: false };
    if (ledger === LEDGER.purchaseReturns || ledger.startsWith("Purchase GST ")) return { parent: "Purchase Accounts", billwise: false };
    if (/^(Output|Input) (CGST|SGST|IGST)$/.test(ledger)) return { parent: "Duties & Taxes", billwise: false };
    if (ledger === LEDGER.walkIn) return { parent: "Sundry Debtors", billwise: true };
    if (ledger === LEDGER.otherSupplier) return { parent: "Sundry Creditors", billwise: true };
    if (ctx.party === "customer") return { parent: "Sundry Debtors", billwise: true };
    if (ctx.party === "supplier") return { parent: "Sundry Creditors", billwise: true };
    return { parent: "Indirect Expenses", billwise: false };
  }

  const partyLedgerKinds = new Map<string, "customer" | "supplier">();
  for (const [id, name] of partyName) partyLedgerKinds.set(name.toLowerCase(), partyKind.get(id) as "customer" | "supplier");
  const expenseLedgerNames = new Set<string>();

  function register(entries: TallyEntry[]) {
    for (const e of entries) {
      const key = e.ledger.toLowerCase();
      if (key === LEDGER.cash.toLowerCase() || registry.has(key)) continue;
      const kind = partyLedgerKinds.get(key);
      const info = parentOf(e.ledger, { party: kind, expense: expenseLedgerNames.has(key) });
      registry.set(key, { name: e.ledger, parent: expenseLedgerNames.has(key) ? "Indirect Expenses" : info.parent, billwise: info.billwise });
    }
  }

  function push(v: TallyVoucher, rounding?: { expected: number }) {
    const label = `${v.type} ${v.number}`;
    if (!v.date) { warnings.push(`${label}: left out, the date is missing.`); return false; }
    const entries = v.entries.filter((e) => e.amount !== 0);
    let residual = sum(entries);
    if (rounding) {
      const roundAmount = -residual;
      if (roundAmount !== 0) {
        if (Math.abs(roundAmount) > ROUND_OFF_LIMIT || Math.abs(roundAmount - rounding.expected) > ROUND_OFF_TOLERANCE) {
          warnings.push(`${label}: left out, it does not add up (difference ${formatAmount(roundAmount)}). Please check this bill.`);
          return false;
        }
        entries.push({ ledger: LEDGER.roundOff, amount: roundAmount });
        residual = 0;
      }
    }
    if (residual !== 0 || entries.length < 2) {
      warnings.push(`${label}: left out, debit and credit do not match (difference ${formatAmount(residual)}).`);
      return false;
    }
    register(entries);
    vouchers.push({ ...v, entries });
    return true;
  }

  // ---- sales
  for (const s of data.sales ?? []) {
    const total = paise(s.total), paid = paise(s.paid), due = total - paid;
    const date = tallyDate(s.date);
    if (total <= 0 || paid < 0 || due < 0) { warnings.push(`Sales ${s.number}: left out, the amounts are not valid.`); continue; }
    const party = customerLedger(s.party_id);
    const entries: TallyEntry[] = [];
    if (paid > 0) entries.push({ ledger: payLedger(s.method), amount: -paid });
    if (due > 0) entries.push({ ledger: party, amount: -due, bill: { name: s.number, type: "New Ref" } });
    let tax = 0;
    for (const l of s.lines ?? []) {
      entries.push({ ledger: `Sales GST ${rateLabel(l.rate)}%`, amount: paise(l.taxable) });
      tax += paise(l.tax);
    }
    entries.push(...taxEntries(tax, s.inter_state, "Output", "credit"));
    push({ type: "Sales", date: date ?? "", number: s.number, partyLedger: due > 0 ? party : payLedger(s.method), narration: `CycleFlow invoice ${s.number}`, entries, order: 0 }, { expected: paise(s.round_off) });
  }

  // ---- purchases
  for (const p of data.purchases ?? []) {
    const total = paise(p.total), paid = paise(p.paid), due = total - paid;
    const date = tallyDate(p.date);
    if (total <= 0 || paid < 0 || due < 0) { warnings.push(`Purchase ${p.number}: left out, the amounts are not valid.`); continue; }
    const party = supplierLedger(p.party_id);
    const entries: TallyEntry[] = [];
    let tax = 0;
    for (const l of p.lines ?? []) {
      entries.push({ ledger: `Purchase GST ${rateLabel(l.rate)}%`, amount: -paise(l.taxable) });
      tax += paise(l.tax);
    }
    entries.push(...taxEntries(tax, p.inter_state, "Input", "debit"));
    if (due > 0) entries.push({ ledger: party, amount: due, bill: { name: p.number, type: "New Ref" } });
    if (paid > 0) entries.push({ ledger: payLedger(p.method), amount: paid });
    push({ type: "Purchase", date: date ?? "", number: p.number, reference: p.reference ?? undefined, partyLedger: party, narration: `CycleFlow purchase ${p.number}`, entries, order: 0 }, { expected: -paise(p.round_off) });
  }

  // ---- returns (credit notes)
  for (const r of data.returns ?? []) {
    const total = paise(r.total), tax = paise(r.tax), cash = paise(r.cash), applied = total - cash;
    if (total <= 0 || tax < 0 || tax > total || cash < 0 || applied < 0) { warnings.push(`Credit Note ${r.number}: left out, the amounts are not valid.`); continue; }
    const party = customerLedger(r.party_id);
    const entries: TallyEntry[] = [{ ledger: LEDGER.salesReturns, amount: -(total - tax) }, ...taxEntries(tax, r.inter_state, "Output", "debit")];
    if (applied > 0) entries.push({ ledger: party, amount: applied, bill: { name: r.invoice_number, type: "Agst Ref" } });
    if (cash > 0) entries.push({ ledger: LEDGER.cash, amount: cash });
    push({ type: "Credit Note", date: tallyDate(r.date) ?? "", number: r.number, partyLedger: applied > 0 ? party : LEDGER.cash, narration: `CycleFlow return against invoice ${r.invoice_number}`, entries, order: 1 });
  }

  // ---- returns to suppliers (debit notes)
  for (const d of data.debitnotes ?? []) {
    const total = paise(d.total), tax = paise(d.tax), cash = paise(d.cash), applied = total - cash;
    if (total <= 0 || tax < 0 || tax > total || cash < 0 || applied < 0) { warnings.push(`Debit Note ${d.number}: left out, the amounts are not valid.`); continue; }
    const party = supplierLedger(d.party_id);
    const entries: TallyEntry[] = [];
    if (applied > 0) entries.push({ ledger: party, amount: -applied, bill: { name: d.purchase_number, type: "Agst Ref" } });
    if (cash > 0) entries.push({ ledger: LEDGER.cash, amount: -cash });
    entries.push({ ledger: LEDGER.purchaseReturns, amount: total - tax }, ...taxEntries(tax, d.inter_state, "Input", "credit"));
    push({ type: "Debit Note", date: tallyDate(d.date) ?? "", number: d.number, partyLedger: applied > 0 ? party : LEDGER.cash, narration: `CycleFlow return to supplier against purchase ${d.purchase_number}`, entries, order: 1 });
  }

  // ---- money received from customers later
  for (const r of data.receipts ?? []) {
    const amount = paise(r.amount);
    if (amount < 0) { // money given back when a bill was corrected to a smaller total
      const to = customerLedger(r.party_id);
      push({ type: "Payment", date: tallyDate(r.date) ?? "", number: `REF-${r.id.slice(0, 8)}`, partyLedger: to, narration: `Money given back on invoice ${r.invoice_number}`, entries: [
        { ledger: to, amount, bill: { name: r.invoice_number, type: "Agst Ref" } },
        { ledger: payLedger(r.method), amount: -amount },
      ], order: 2 });
      continue;
    }
    if (amount <= 0) { warnings.push(`Receipt for ${r.invoice_number}: left out, the amount is not valid.`); continue; }
    const party = customerLedger(r.party_id);
    push({ type: "Receipt", date: tallyDate(r.date) ?? "", number: `RCT-${r.id.slice(0, 8)}`, partyLedger: party, narration: `Payment received against invoice ${r.invoice_number}`, entries: [
      { ledger: payLedger(r.method), amount: -amount },
      { ledger: party, amount, bill: { name: r.invoice_number, type: "Agst Ref" } },
    ], order: 2 });
  }

  // ---- balances written off
  for (const w of data.writeoffs ?? []) {
    const amount = paise(w.amount), gst = paise(w.gst);
    if (amount === 0 && gst === 0) continue; // less than one paisa (old rounding leftovers): nothing to post in Tally
    if (amount <= 0 || gst < 0 || gst > amount) { warnings.push(`Write-off for ${w.invoice_number}: left out, the amounts are not valid.`); continue; }
    const party = customerLedger(w.party_id);
    push({ type: "Journal", date: tallyDate(w.date) ?? "", number: `WO-${w.invoice_number}`, partyLedger: party, narration: `Balance written off on invoice ${w.invoice_number}`, entries: [
      { ledger: LEDGER.salesWriteOff, amount: -(amount - gst) },
      ...taxEntries(gst, w.inter_state, "Output", "debit"),
      { ledger: party, amount, bill: { name: w.invoice_number, type: "Agst Ref" } },
    ], order: 2 });
  }

  // ---- money paid to suppliers later
  for (const p of data.payments ?? []) {
    const amount = paise(p.amount);
    if (amount <= 0) { warnings.push(`Payment for ${p.invoice_number}: left out, the amount is not valid.`); continue; }
    const party = supplierLedger(p.party_id);
    push({ type: "Payment", date: tallyDate(p.date) ?? "", number: `PAY-${p.id.slice(0, 8)}`, partyLedger: party, narration: `Payment made against purchase ${p.invoice_number}`, entries: [
      { ledger: party, amount: -amount, bill: { name: p.invoice_number, type: "Agst Ref" } },
      { ledger: payLedger(p.method), amount },
    ], order: 2 });
  }

  // ---- expenses (paid from Cash, the same way the books record them)
  for (const e of data.expenses ?? []) {
    const amount = paise(e.amount);
    if (amount <= 0) { warnings.push(`Expense ${e.category}: left out, the amount is not valid.`); continue; }
    const ledger = expenseLedger(e.category);
    expenseLedgerNames.add(ledger.toLowerCase());
    push({ type: "Payment", date: tallyDate(e.date) ?? "", number: `EXP-${e.id.slice(0, 8)}`, partyLedger: LEDGER.cash, narration: `Expense: ${cleanText(e.category) || "Uncategorized"}`, entries: [
      { ledger, amount: -amount },
      { ledger: LEDGER.cash, amount },
    ], order: 3 });
  }

  vouchers.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.number.localeCompare(b.number));
  const ledgers = [...registry.values()].sort((a, b) => a.parent.localeCompare(b.parent) || a.name.localeCompare(b.name));

  // amount of a document = the side of the voucher that equals the bill total (rounding line left out)
  const tally = (type: VoucherType, tag?: string) => {
    const list = vouchers.filter((v) => v.type === type && (tag ? v.number.startsWith(tag) : true));
    const creditSide = type === "Purchase" || type === "Payment";
    const amount = list.reduce(
      (s, v) => s + v.entries.filter((e) => e.ledger !== LEDGER.roundOff && (creditSide ? e.amount > 0 : e.amount < 0)).reduce((x, e) => x + Math.abs(e.amount), 0),
      0
    );
    return { count: list.length, amount: amount / 100 };
  };
  const summary: TallyBuild["summary"] = {
    sales: tally("Sales"),
    returns: tally("Credit Note"),
    receipts: tally("Receipt"),
    writeoffs: tally("Journal"),
    purchases: tally("Purchase"),
    payments: tally("Payment", "PAY-"),
    debitnotes: tally("Debit Note"),
    expenses: tally("Payment", "EXP-"),
    ledgers: ledgers.length,
  };

  return { ledgersXml: writeLedgersXml(ledgers), vouchersXml: writeVouchersXml(vouchers), vouchers, ledgers, warnings, summary };
}

// ---------------------------------------------------------------- XML writers
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

export function writeLedgersXml(ledgers: TallyLedger[]): string {
  const body = ledgers
    .map(
      (l) =>
        `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER ACTION="Create"><NAME>${escapeXml(l.name)}</NAME><PARENT>${escapeXml(l.parent)}</PARENT>${l.billwise ? "<ISBILLWISEON>Yes</ISBILLWISEON>" : ""}</LEDGER></TALLYMESSAGE>`
    )
    .join("\n");
  return `${XML_HEAD}<ENVELOPE>\n<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n<BODY><IMPORTDATA>\n<REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC>\n<REQUESTDATA>\n${body}\n</REQUESTDATA>\n</IMPORTDATA></BODY>\n</ENVELOPE>\n`;
}

function entryXml(e: TallyEntry, partyLedger: string): string {
  const debit = e.amount < 0;
  const amount = formatAmount(e.amount);
  const bill = e.bill
    ? `<BILLALLOCATIONS.LIST><NAME>${escapeXml(e.bill.name)}</NAME><BILLTYPE>${e.bill.type}</BILLTYPE><AMOUNT>${amount}</AMOUNT></BILLALLOCATIONS.LIST>`
    : "";
  return `<LEDGERENTRIES.LIST><LEDGERNAME>${escapeXml(e.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${debit ? "Yes" : "No"}</ISDEEMEDPOSITIVE>${e.ledger === partyLedger ? "<ISPARTYLEDGER>Yes</ISPARTYLEDGER>" : ""}<AMOUNT>${amount}</AMOUNT>${bill}</LEDGERENTRIES.LIST>`;
}

export function voucherXml(v: TallyVoucher): string {
  return (
    `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${v.type}" ACTION="Create" OBJVIEW="Accounting Voucher View">` +
    `<DATE>${v.date}</DATE><VOUCHERTYPENAME>${v.type}</VOUCHERTYPENAME><VOUCHERNUMBER>${escapeXml(v.number)}</VOUCHERNUMBER>` +
    (v.reference ? `<REFERENCE>${escapeXml(v.reference)}</REFERENCE>` : "") +
    `<PARTYLEDGERNAME>${escapeXml(v.partyLedger)}</PARTYLEDGERNAME><NARRATION>${escapeXml(v.narration)}</NARRATION><ISINVOICE>No</ISINVOICE>` +
    v.entries.map((e) => entryXml(e, v.partyLedger)).join("") +
    `</VOUCHER></TALLYMESSAGE>`
  );
}

export function writeVouchersXml(vouchers: TallyVoucher[]): string {
  return `${XML_HEAD}<ENVELOPE>\n<HEADER><VERSION>1</VERSION><TALLYREQUEST>Import</TALLYREQUEST><TYPE>Data</TYPE><ID>Vouchers</ID></HEADER>\n<BODY><DESC></DESC><DATA>\n${vouchers.map(voucherXml).join("\n")}\n</DATA></BODY>\n</ENVELOPE>\n`;
}

// ---------------------------------------------------------------- older helper, kept so nothing else breaks
export function generateTallySalesXML(
  _shopName: string,
  invoices: { invoiceNumber: string; date: string; partyName: string; amount: number }[]
): string {
  const vouchers: TallyVoucher[] = invoices.map((i) => ({
    type: "Sales",
    date: i.date,
    number: i.invoiceNumber,
    partyLedger: i.partyName,
    narration: `CycleFlow invoice ${i.invoiceNumber}`,
    entries: [
      { ledger: i.partyName, amount: -paise(i.amount), bill: { name: i.invoiceNumber, type: "New Ref" } },
      { ledger: "Sales", amount: paise(i.amount) },
    ],
    order: 0,
  }));
  return writeVouchersXml(vouchers);
}
