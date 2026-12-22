import { describe, it, expect } from "vitest";
import { buildTally, type TallyData } from "./tally-export";
import { readableDate, readableLineRows, readableVoucherRows } from "./tally-readable";

const data: TallyData = {
  org: { name: "Test Shop" }, from: "2026-12-01", to: "2026-12-31",
  sales: [{ id: "s1", number: "INV-202612-00020", date: "2026-12-07", party_id: null, inter_state: false, total: 13000, round_off: 0, paid: 13000, method: "cash", lines: [{ rate: 18, taxable: 11017, tax: 1983 }] }],
  returns: [], receipts: [], writeoffs: [], purchases: [], payments: [], expenses: [],
  debitnotes: [{ id: "d1", number: "DN-202612-00001", date: "2026-12-21", party_id: "k", purchase_number: "PUR-202612-00002", inter_state: true, total: 3268, tax: 156, cash: 0 }],
  parties: [{ id: "k", kind: "supplier", name: "KROSS", rank: 1 }],
};

describe("readable Tally view", () => {
  const built = buildTally(data);

  it("turns Tally dates into DD-MM-YYYY", () => {
    expect(readableDate("20261207")).toBe("07-12-2026");
  });

  it("shows one row per voucher with its total and what was debited and credited", () => {
    const rows = readableVoucherRows(built);
    expect(rows).toHaveLength(2);
    const sale = rows.find((r) => r.number === "INV-202612-00020")!;
    expect(sale.type).toBe("Sales");
    expect(sale.amount).toBe(13000);
    expect(sale.debit).toBe("Cash 13,000.00");
    expect(sale.credit).toContain("Sales GST 18% 11,017.00");
    expect(sale.credit).toContain("Output CGST 991.50");
    const dn = rows.find((r) => r.number === "DN-202612-00001")!;
    expect(dn.party).toBe("KROSS");
    expect(dn.amount).toBe(3268);
    expect(dn.bill).toBe("Agst Ref PUR-202612-00002");
  });

  it("lists every ledger line, and debits equal credits", () => {
    const lines = readableLineRows(built);
    const dr = lines.reduce((s, l) => s + (l.debit ?? 0), 0);
    const cr = lines.reduce((s, l) => s + (l.credit ?? 0), 0);
    expect(lines.length).toBe(built.vouchers.reduce((s, v) => s + v.entries.length, 0));
    expect(Math.round(dr * 100)).toBe(Math.round(cr * 100));
    expect(lines.every((l) => (l.debit === null) !== (l.credit === null))).toBe(true);
  });
});
