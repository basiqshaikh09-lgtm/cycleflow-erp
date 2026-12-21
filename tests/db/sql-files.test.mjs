import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "../../sql/");
const db = new PGlite();
let pass = 0, fail = 0;
const results = [];
function ok(cond, label, extra = "") {
  if (cond) { pass++; results.push(`  PASS ${label}`); }
  else { fail++; results.push(`  FAIL ${label} ${extra}`); }
}
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
async function asUser(uid) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`);
}
async function asAdmin() { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
async function expectError(fn, needle, label) {
  try { await fn(); ok(false, label, "(no error)"); }
  catch (e) { ok(String(e.message).includes(needle), label, `(got: ${e.message})`); }
}
const num = (v) => Number(v);

await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));

// ---------------------------------------------------------------- setup (as database admin)
const U = {
  owner: "00000000-0000-0000-0000-0000000000a1", staff: "00000000-0000-0000-0000-0000000000a2",
  mech: "00000000-0000-0000-0000-0000000000a3", acct: "00000000-0000-0000-0000-0000000000a4",
  other: "00000000-0000-0000-0000-0000000000b1",
};
const ORG = "10000000-0000-0000-0000-000000000001", ORG2 = "10000000-0000-0000-0000-000000000002";
await db.exec(`
  insert into auth.users (id) values ('${U.owner}'),('${U.staff}'),('${U.mech}'),('${U.acct}'),('${U.other}');
  insert into organizations (id, name, state, owner_id, timezone) values
    ('${ORG}', 'Test Cycles', 'Karnataka', '${U.owner}', 'Asia/Kolkata'),
    ('${ORG2}', 'Other Shop', 'karnataka ', '${U.other}', 'Asia/Kolkata');
  insert into org_members (organization_id, user_id, role) values
    ('${ORG}', '${U.owner}', 'owner'), ('${ORG}', '${U.staff}', 'staff'),
    ('${ORG}', '${U.mech}', 'mechanic'), ('${ORG}', '${U.acct}', 'accountant'),
    ('${ORG2}', '${U.other}', 'owner');
  insert into warehouses (id, organization_id, name, is_default) values
    ('20000000-0000-0000-0000-000000000001', '${ORG}', 'Main', true);
  insert into products (id, organization_id, name, sku, purchase_price, selling_price, gst_rate) values
    ('30000000-0000-0000-0000-000000000001', '${ORG}', 'Tyre', 'TYRE', 100, 236, 18),
    ('30000000-0000-0000-0000-000000000002', '${ORG}', 'Tube', 'TUBE', 50, 105, 5);
  insert into customers (id, organization_id, name, state) values
    ('40000000-0000-0000-0000-000000000001', '${ORG}', 'Same State', 'Karnataka'),
    ('40000000-0000-0000-0000-000000000002', '${ORG}', 'Short Name', 'KA '),
    ('40000000-0000-0000-0000-000000000003', '${ORG}', 'Empty State', ''),
    ('40000000-0000-0000-0000-000000000004', '${ORG}', 'Chennai', 'TamilNadu');
  insert into suppliers (id, organization_id, name, state) values
    ('50000000-0000-0000-0000-000000000001', '${ORG}', 'Local Supplier', 'karnataka'),
    ('50000000-0000-0000-0000-000000000002', '${ORG}', 'Mumbai Supplier', 'MH');
`);
const P1 = "30000000-0000-0000-0000-000000000001", P2 = "30000000-0000-0000-0000-000000000002";
const C1 = "40000000-0000-0000-0000-000000000001", C2 = "40000000-0000-0000-0000-000000000002";
const C3 = "40000000-0000-0000-0000-000000000003";
const S1 = "50000000-0000-0000-0000-000000000001", S2 = "50000000-0000-0000-0000-000000000002";

const sale = (cust, items, paid = 0, disc = 0, key = null) =>
  one(`select complete_sale($1, $2, $3::jsonb, $4, 'cash', $5, $6) as id`, [ORG, cust, JSON.stringify(items), disc, paid, key]).then((r) => r.id);
const purchase = (sup, items, paid = 0, disc = 0) =>
  one(`select complete_purchase($1, $2, $3::jsonb, $4, 'cash', $5) as id`, [ORG, sup, JSON.stringify(items), disc, paid]).then((r) => r.id);

// ---------------------------------------------------------------- BEFORE the new files (today's live behaviour)
results.push("Before the new files (how the live database behaves today):");
await asUser(U.owner);
await purchase(S1, [{ product_id: P1, quantity: 20, unit_cost: 100 }, { product_id: P2, quantity: 20, unit_cost: 50 }], 0, 0);
const oldSale = await sale(C1, [{ product_id: P1, quantity: 1, unit_price: 236 }], 236);
const emptyStateSale = await sale(C3, [{ product_id: P2, quantity: 1, unit_price: 105 }], 105);
const r0 = await one(`select is_inter_state from sales_invoices where id = $1`, [emptyStateSale]);
results.push(`  INFO a customer saved with an empty state ('') is billed as OTHER state (IGST): ${r0.is_inter_state}`);

// ---------------------------------------------------------------- apply the files, twice each
await asAdmin();
results.push("Running the 3 files (each twice, to prove they are safe to re-run):");
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql"]) {
  for (const n of [1, 2]) {
    try { await db.exec(fs.readFileSync(SQL + f, "utf8")); ok(true, `${f} run ${n}`); }
    catch (e) { ok(false, `${f} run ${n}`, e.message); }
  }
}

// ---------------------------------------------------------------- STATE NAMES
results.push("State names:");
const st = async (s) => (await one(`select normalize_state($1) as v`, [s])).v;
const cases = [["KA", "Karnataka"], ["karnataka ", "Karnataka"], ["Karnataka State", "Karnataka"], ["29", "Karnataka"], ["TN", "Tamil Nadu"],
  ["Tamilnadu", "Tamil Nadu"], ["Orissa", "Odisha"], ["Pondicherry", "Puducherry"], ["New Delhi", "Delhi"], ["Uttar Pradesh", "Uttar Pradesh"],
  ["UTTARAKHAND", "Uttarakhand"], ["Uttaranchal", "Uttarakhand"], ["Jammu & Kashmir", "Jammu and Kashmir"], ["Andaman & Nicobar", "Andaman and Nicobar Islands"],
  ["Telengana", "Telangana"], ["Daman and Diu", "Dadra and Nagar Haveli and Daman and Diu"], ["West-Bengal", "West Bengal"], ["mh", "Maharashtra"],
  ["", null], ["   ", null], [null, null], ["Some Place", "Some Place"]];
for (const [input, want] of cases) { const got = await st(input); ok(got === want, `"${input}" -> ${want}`, `(got ${got})`); }
const all36 = await q(`select name, normalize_state(name) as n, normalize_state(lower(name)) as l, normalize_state(upper(name)) as u, normalize_state(gst_code) as c from indian_states`);
ok(all36.length === 36, "36 official names in the list");
ok(all36.every((r) => r.n === r.name && r.l === r.name && r.u === r.name && r.c === r.name), "every official name, in any capitals and by GST code, stays itself");
const custs = await q(`select name, state from customers where organization_id = $1 order by name`, [ORG]);
ok(custs.find((c) => c.name === "Short Name").state === "Karnataka", "existing customer 'KA ' cleaned to Karnataka");
ok(custs.find((c) => c.name === "Empty State").state === null, "existing customer with empty state becomes 'not set'");
ok(custs.find((c) => c.name === "Chennai").state === "Tamil Nadu", "existing customer 'TamilNadu' cleaned");
ok((await one(`select state from suppliers where id = $1`, [S2])).state === "Maharashtra", "existing supplier 'MH' cleaned");
ok((await one(`select state from organizations where id = $1`, [ORG2])).state === "Karnataka", "existing shop 'karnataka ' cleaned");
await asUser(U.staff);
await q(`insert into customers (organization_id, name, state) values ($1, 'New TN', 'tn')`, [ORG]);
ok((await one(`select state from customers where name = 'New TN'`)).state === "Tamil Nadu", "a new customer typed as 'tn' is saved as Tamil Nadu");
await q(`update customers set state = '' where name = 'New TN'`);
ok((await one(`select state from customers where name = 'New TN'`)).state === null, "clearing a customer's state saves 'not set', not ''");
await asUser(U.owner);
const fixedSale = await sale(C3, [{ product_id: P2, quantity: 1, unit_price: 105 }], 105);
ok((await one(`select is_inter_state from sales_invoices where id = $1`, [fixedSale])).is_inter_state === false, "customer without a state is now billed as same state");
ok((await one(`select is_inter_state from sales_invoices where id = $1`, [emptyStateSale])).is_inter_state === true, "bill made before the fix is left unchanged");
const c2sale = await sale(C2, [{ product_id: P2, quantity: 1, unit_price: 105 }], 105);
ok((await one(`select is_inter_state from sales_invoices where id = $1`, [c2sale])).is_inter_state === false, "customer once saved as 'KA' is billed as same state");
const unknown = await q(`select count(*)::int as n from customers where state is not null and state not in (select name from indian_states)`);
ok(unknown[0].n === 0, "no unrecognised states left in the test data");

// ---------------------------------------------------------------- COST OF GOODS
results.push("Cost of goods:");
await asAdmin();
ok(num((await one(`select unit_cost from sales_invoice_items where invoice_id = $1`, [oldSale])).unit_cost) === 100, "sale made before the file got today's purchase price (100)");
await asUser(U.owner);
const s1 = await sale(C1, [{ product_id: P1, quantity: 2, unit_price: 236 }], 472);
ok(num((await one(`select unit_cost from sales_invoice_items where invoice_id = $1`, [s1])).unit_cost) === 100, "new sale line saves cost 100");
const today = (await one(`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).d;
const pl = async () => (await one(`select get_profit_loss($1, $2::date, $2::date) as r`, [ORG, today])).r;
const cogsBefore = num((await pl()).cogs);
await q(`update products set purchase_price = 150 where id = $1`, [P1]);
ok(num((await pl()).cogs) === cogsBefore, "changing the purchase price later does NOT change past profit", `(${cogsBefore} -> ${(await pl()).cogs})`);
const s2 = await sale(C1, [{ product_id: P1, quantity: 1, unit_price: 236 }], 236);
ok(num((await one(`select unit_cost from sales_invoice_items where invoice_id = $1`, [s2])).unit_cost) === 150, "the next sale uses the new cost 150");
ok(num((await pl()).cogs) === cogsBefore + 150, "profit report adds 150 for the new sale");
const j1 = await one(`select sum(l.debit) as d from journal_entries e join journal_entry_lines l on l.journal_entry_id = e.id join chart_of_accounts a on a.id = l.account_id where e.dedupe_key = $1 and a.code = '5000'`, ["sale:" + s1]);
ok(num(j1.d) === 200, "sale's accounting entry books cost 200 (2 x 100)");
const cn = (await one(`select create_credit_note($1, $2, $3::jsonb, 'test', null) as id`, [ORG, s1, JSON.stringify([{ product_id: P1, quantity: 1 }])])).id;
await asAdmin();
ok(num((await one(`select unit_cost from credit_note_items where credit_note_id = $1`, [cn])).unit_cost) === 100, "return takes back the cost saved on the sale (100, not today's 150)");
const jcn = await one(`select sum(l.debit) as d from journal_entries e join journal_entry_lines l on l.journal_entry_id = e.id join chart_of_accounts a on a.id = l.account_id where e.dedupe_key = $1 and a.code = '1200'`, ["creditnote:" + cn]);
ok(num(jcn.d) === 100, "return puts 100 back into Inventory in the books");
await asUser(U.owner);
ok(num((await pl()).cogs) === cogsBefore + 150 - 100, "profit report removes the returned item's cost");
// tamper check: a cost sent from the browser is ignored
const quo = (await one(`insert into sales_invoices (organization_id, invoice_number, type) values ($1, 'QT-T1', 'quotation') returning id`, [ORG])).id;
await q(`insert into sales_invoice_items (invoice_id, product_id, quantity, unit_price, total, unit_cost) values ($1, $2, 1, 236, 236, 1)`, [quo, P1]);
await asAdmin();
ok(num((await one(`select unit_cost from sales_invoice_items where invoice_id = $1`, [quo])).unit_cost) === 150, "a cost sent from the browser is ignored (product cost used)");
await q(`update sales_invoice_items set unit_cost = 1 where invoice_id = $1`, [s1]);
ok(num((await one(`select unit_cost from sales_invoice_items where invoice_id = $1`, [s1])).unit_cost) === 100, "a saved cost cannot be changed afterwards");

// ---------------------------------------------------------------- PURCHASE RETURNS
results.push("Purchase returns:");
await asUser(U.owner);
const stockOf = async (p) => num((await one(`select stock from products where id = $1`, [p])).stock);
const due = async (b) => num((await one(`select amount_due from purchase_invoices where id = $1`, [b])).amount_due);
const supDue = async (s) => num((await one(`select outstanding_amount from suppliers where id = $1`, [s])).outstanding_amount);
const dn = (bill, items, key = null, reason = "damaged") =>
  one(`select create_debit_note($1, $2, $3::jsonb, $4, $5) as id`, [ORG, bill, JSON.stringify(items), reason, key]).then((r) => r.id);

const b1 = await purchase(S1, [{ product_id: P1, quantity: 10, unit_cost: 100 }, { product_id: P2, quantity: 4, unit_cost: 50.5 }], 0, 10);
const bill1 = await one(`select * from purchase_invoices where id = $1`, [b1]);
results.push(`  INFO test bill: subtotal ${bill1.subtotal}, discount ${bill1.discount}, tax ${bill1.tax}, total ${bill1.total}, round-off ${bill1.round_off}`);
const st1 = await stockOf(P1), supBefore = await supDue(S1), dueBefore = await due(b1);
const d1 = await dn(b1, [{ product_id: P1, quantity: 3 }], "key-dn-1");
const dn1 = await one(`select * from debit_notes where id = $1`, [d1]);
ok(dn1.debit_note_number.startsWith("DN-"), "debit note gets a DN- number", dn1.debit_note_number);
ok((await stockOf(P1)) === st1 - 3, "stock goes down by 3");
ok((await due(b1)) === dueBefore - num(dn1.total), "bill's amount due goes down by the return value");
ok((await supDue(S1)) === supBefore - num(dn1.total), "supplier balance goes down by the return value");
ok(num(dn1.cash_refund) === 0 && num(dn1.applied_to_due) === num(dn1.total), "unpaid bill: the whole return comes off the due");
const again = await dn(b1, [{ product_id: P1, quantity: 3 }], "key-dn-1");
ok(again === d1 && (await stockOf(P1)) === st1 - 3, "pressing Save twice does not return twice");
await dn(b1, [{ product_id: P1, quantity: 7 }, { product_id: P2, quantity: 4 }]);
const allDn = await one(`select sum(total) as t, sum(tax_amount) as x from debit_notes where purchase_invoice_id = $1`, [b1]);
ok(num(allDn.t) === num(bill1.total), "returning everything gives back exactly the bill total", `(${allDn.t} vs ${bill1.total})`);
ok(num(allDn.x) === num(bill1.tax), "returning everything gives back exactly the bill's GST", `(${allDn.x} vs ${bill1.tax})`);
ok((await due(b1)) === 0, "bill fully returned: nothing left to pay");
await expectError(() => dn(b1, [{ product_id: P1, quantity: 1 }]), "over_return", "cannot return more than was bought");
await expectError(() => dn(b1, [{ product_id: "30000000-0000-0000-0000-000000000099", quantity: 1 }]), "not_found", "cannot return a product that is not on the bill");
await expectError(() => dn(b1, []), "invalid_request", "empty return is refused");

const b2 = await purchase(S1, [{ product_id: P2, quantity: 5, unit_cost: 50 }], 263, 0);
const d2 = await dn(b2, [{ product_id: P2, quantity: 2 }]);
const dn2 = await one(`select * from debit_notes where id = $1`, [d2]);
ok(num(dn2.cash_refund) === num(dn2.total) && num(dn2.applied_to_due) === 0, "paid bill: the return is recorded as cash back from the supplier");
const b3 = await purchase(S1, [{ product_id: P1, quantity: 2, unit_cost: 100 }], 100, 0);
const d3 = await dn(b3, [{ product_id: P1, quantity: 2 }]);
const dn3 = await one(`select * from debit_notes where id = $1`, [d3]);
ok(num(dn3.applied_to_due) === 136 && num(dn3.cash_refund) === 100, "part-paid bill: first clears the due (136), rest is cash (100)", JSON.stringify([dn3.applied_to_due, dn3.cash_refund]));

const b4 = await purchase(S2, [{ product_id: P2, quantity: 2, unit_cost: 50 }], 0, 0);
ok((await one(`select is_inter_state from purchase_invoices where id = $1`, [b4])).is_inter_state === true, "Mumbai supplier bill is other-state (IGST)");
await dn(b4, [{ product_id: P2, quantity: 1 }]);

// awkward amounts: paise rounding, returned in several small parts
const b6 = await purchase(S1, [{ product_id: P1, quantity: 7, unit_cost: 33.33 }, { product_id: P2, quantity: 3, unit_cost: 19.99 }], 0, 3);
const bill6 = await one(`select * from purchase_invoices where id = $1`, [b6]);
results.push(`  INFO awkward bill: subtotal ${bill6.subtotal}, discount ${bill6.discount}, tax ${bill6.tax}, total ${bill6.total}, round-off ${bill6.round_off}`);
for (const qn of [2, 1, 3, 1]) await dn(b6, [{ product_id: P1, quantity: qn }]);
await dn(b6, [{ product_id: P2, quantity: 1 }]);
await dn(b6, [{ product_id: P2, quantity: 2 }]);
const all6 = await one(`select sum(total) as t, sum(tax_amount) as x from debit_notes where purchase_invoice_id = $1`, [b6]);
ok(num(all6.t) === num(bill6.total) && num(all6.x) === num(bill6.tax), "awkward bill returned in 6 parts: totals and GST match the bill exactly", `(${all6.t}/${all6.x} vs ${bill6.total}/${bill6.tax})`);
ok((await due(b6)) === 0, "awkward bill: nothing left to pay");

// stock already sold -> cannot return
const b5 = await purchase(S1, [{ product_id: P2, quantity: 1, unit_cost: 50 }], 0, 0);
await asAdmin();
const stockNow = await stockOf(P2);
await asUser(U.owner);
await sale(C1, [{ product_id: P2, quantity: stockNow, unit_price: 105 }], 105 * stockNow);
const dnCount = num((await one(`select count(*) from debit_notes`)).count);
await expectError(() => dn(b5, [{ product_id: P2, quantity: 1 }]), "insufficient_stock", "cannot return goods that are no longer in stock");
ok(num((await one(`select count(*) from debit_notes`)).count) === dnCount, "a failed return leaves nothing half-saved");

// roles and other shops
await asUser(U.mech);
await expectError(() => dn(b3, [{ product_id: P1, quantity: 1 }]), "not_authorized", "mechanic cannot return goods");
await asUser(U.other);
await expectError(() => one(`select create_debit_note($1, $2, $3::jsonb, null, null)`, [ORG, b3, JSON.stringify([{ product_id: P1, quantity: 1 }])]), "not_authorized", "another shop cannot return our goods");
await expectError(() => one(`select create_debit_note($1, $2, $3::jsonb, null, null)`, [ORG2, b3, JSON.stringify([{ product_id: P1, quantity: 1 }])]), "not_found", "another shop cannot use our bill from its own shop");
ok(num((await one(`select count(*) from debit_notes`)).count) === 0, "another shop sees none of our returns");
await asUser(U.staff);
ok(num((await one(`select count(*) from debit_notes`)).count) > 0, "our staff can see our returns");
await expectError(() => q(`insert into debit_notes (organization_id, purchase_invoice_id, debit_note_number) values ($1, $2, 'X')`, [ORG, b3]), "permission denied", "nobody can type a return straight into the table");
await expectError(() => q(`update debit_notes set total = 1`), "permission denied", "nobody can change a saved return");

// books always balance
await asAdmin();
const unb = await q(`select e.dedupe_key, sum(l.debit) - sum(l.credit) as diff from journal_entries e join journal_entry_lines l on l.journal_entry_id = e.id group by e.id, e.dedupe_key having abs(sum(l.debit) - sum(l.credit)) > 0.001`);
ok(unb.length === 0, "every accounting entry balances (debits = credits)", JSON.stringify(unb));
const dnj = await q(`select e.dedupe_key from journal_entries e where e.reference_type = 'debit_note'`);
const dnc = num((await one(`select count(*) from debit_notes`)).count);
ok(dnj.length === dnc, "every return posted exactly one accounting entry", `${dnj.length} vs ${dnc}`);
const supCheck = await one(`select s.outstanding_amount as bal, (select coalesce(sum(amount_due), 0) from purchase_invoices where supplier_id = s.id) as dues from suppliers s where s.id = $1`, [S1]);
ok(num(supCheck.bal) === num(supCheck.dues), "supplier balance equals the dues left on its bills", JSON.stringify(supCheck));
const inv = await one(`select coalesce(sum(l.debit - l.credit), 0) as bal from journal_entry_lines l join chart_of_accounts a on a.id = l.account_id where a.organization_id = $1 and a.code = '2000'`, [ORG]);
const allDues = await one(`select coalesce(sum(amount_due), 0) as d from purchase_invoices where organization_id = $1`, [ORG]);
ok(-num(inv.bal) === num(allDues.d), "Accounts Payable in the books equals all unpaid supplier bills", `${-num(inv.bal)} vs ${allDues.d}`);

// GST report and Tally export
await asUser(U.acct);
const gst = (await one(`select get_gst_report($1, $2::date, $2::date) as r`, [ORG, today])).r;
const dnTax = await one(`select coalesce(sum(case when not p.is_inter_state then d.tax_amount end), 0) as intra, coalesce(sum(case when p.is_inter_state then d.tax_amount end), 0) as inter from debit_notes d join purchase_invoices p on p.id = d.purchase_invoice_id`);
ok(gst.purchase_returns && num(gst.purchase_returns.intra_tax) === num(dnTax.intra) && num(gst.purchase_returns.inter_tax) === num(dnTax.inter), "GST report shows input credit given back (same state and other state)", JSON.stringify(gst.purchase_returns && [gst.purchase_returns.intra_tax, gst.purchase_returns.inter_tax]));
ok(gst.purchase_returns.list.length === dnc, "GST report lists every return");
ok(gst.sales && gst.purchases && gst.returns && gst.hsn, "GST report still has all its old parts");
const tally = (await one(`select get_tally_export($1, $2::date, $2::date) as r`, [ORG, today])).r;
ok(Array.isArray(tally.debitnotes) && tally.debitnotes.length === dnc, "Tally export includes the returns");
ok(tally.parties.some((p) => p.id === S2), "Tally export includes the supplier of a return");
await asUser(U.staff);
await expectError(() => one(`select get_gst_report($1, $2::date, $2::date)`, [ORG, today]), "not_authorized", "staff still cannot open the GST report");

// re-run the files once more with data in place: nothing changes
await asAdmin();
const snap = async () => JSON.stringify(await q(`select (select sum(unit_cost) from sales_invoice_items) a, (select string_agg(coalesce(state,'-'), ',' order by id) from customers) b, (select count(*) from debit_notes) c, (select sum(total) from debit_notes) d`));
const before = await snap();
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
ok((await snap()) === before, "running all 3 files again with real data changes nothing");

console.log(results.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
