import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "../../sql/");
const db = new PGlite();
let pass = 0, fail = 0; const out = [];
const ok = (c, l, x = "") => { c ? pass++ : fail++; out.push(`  ${c ? "PASS" : "FAIL"} ${l} ${c ? "" : x}`); };
const q = async (s, p) => (await db.query(s, p)).rows; const one = async (s, p) => (await q(s, p))[0];
const num = Number;
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
const O = "00000000-0000-0000-0000-0000000000a1", G = "10000000-0000-0000-0000-000000000001", W = "10000000-0000-0000-0000-000000000002";
await db.exec(`insert into auth.users(id) values('${O}');
 insert into organizations(id,name,state,owner_id,timezone) values('${G}','Godwin Cycles Trading','Karnataka','${O}','Asia/Kolkata'),('${W}','First Wheel','Karnataka','${O}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${G}','${O}','owner'),('${W}','${O}','owner');`);
// chart of accounts like the live shop
for (const org of [G, W]) for (const [c, n, t] of [["1000","Cash","asset"],["1100","Receivable","asset"],["1200","Inventory","asset"],["1300","GST Input","asset"],["2000","Payable","liability"],["2100","GST Payable","liability"],["3000","Equity","equity"],["4000","Sales Revenue","revenue"],["5000","COGS","expense"],["5100","Opex","expense"]])
  await q(`insert into chart_of_accounts(organization_id,code,name,type) values($1,$2,$3,$4)`, [org, c, n, t]);
const acc = async (org, c) => (await one(`select id from chart_of_accounts where organization_id=$1 and code=$2`, [org, c])).id;
// old-style entries exactly like the live ones
async function oldSale(org, num_, sub, tax, total, paid, cost, date) {
  const s = (await one(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,discount,tax,total,amount_paid,amount_due) values($1,$2,'invoice',$3,0,$4,$5,$6,0) returning id`, [org, num_, sub, tax, total, paid])).id;
  const e = (await one(`insert into journal_entries(organization_id,entry_date,description,reference_type,reference_id) values($1,$2,'Sale invoice','sales_invoice',$3) returning id`, [org, date, s])).id;
  for (const [c, d, cr] of [["1000", paid, 0], ["1200", 0, cost], ["4000", 0, total], ["5000", cost, 0]]) await q(`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit) values($1,$2,$3,$4)`, [e, await acc(org, c), d, cr]);
  return e;
}
async function oldPurchase(org, num_, sub, tax, total, date) {
  const p = (await one(`insert into purchase_invoices(organization_id,invoice_number,subtotal,discount,tax,total,amount_paid,amount_due) values($1,$2,$3,0,$4,$5,$5,0) returning id`, [org, num_, sub, tax, total])).id;
  const e = (await one(`insert into journal_entries(organization_id,entry_date,description,reference_type,reference_id) values($1,$2,'Purchase invoice','purchase_invoice',$3) returning id`, [org, date, p])).id;
  for (const [c, d, cr] of [["1200", total, 0], ["1000", 0, total]]) await q(`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit) values($1,$2,$3,$4)`, [e, await acc(org, c), d, cr]);
  return e;
}
const e4 = await oldSale(G, "INV-202608-00004", 15999, 799.95, 16798.95, 16900, 13800, "2026-08-26");
const e9 = await oldSale(G, "INV-202608-00009", 9333.33, 466.6665, 9799.9965, 9800, 4500, "2026-08-29");
const e10 = await oldSale(G, "INV-202608-00010", 9333.33, 466.6665, 9799.9965, 9800, 4500, "2026-08-31");
const eOk = await oldSale(G, "INV-202607-00001", 1000, 180, 1180, 1180, 700, "2026-07-21");
const eP = await oldPurchase(G, "PUR-202607-00001", 10000, 1800, 11800, "2026-07-21");
// a shop that was never affected, and a modern correct entry that must not change
const eW = await oldSale(W, "INV-202612-00001", 1000, 180, 1180, 1180, 700, "2026-12-15");
await q(`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit) values($1,$2,180,0),($1,$3,0,180)`, [eW, await acc(W, "4000"), await acc(W, "2100")]);
const snapW = JSON.stringify(await q(`select account_id,debit,credit from journal_entry_lines where journal_entry_id=$1 order by account_id, debit`, [eW]));
// a sales entry that looks different (GST not inside Sales) must be skipped
const sOdd = (await one(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,discount,tax,total,amount_paid,amount_due) values($1,'INV-ODD','invoice',1000,0,180,1180,1180,0) returning id`, [G])).id;
const eOdd = (await one(`insert into journal_entries(organization_id,entry_date,description,reference_type,reference_id) values($1,'2026-07-22','Sale invoice','sales_invoice',$2) returning id`, [G, sOdd])).id;
for (const [c, d, cr] of [["1000", 1180, 0], ["4000", 0, 1000], ["5100", 0, 180]]) await q(`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit) values($1,$2,$3,$4)`, [eOdd, await acc(G, c), d, cr]);

const before = await one(`select sum(l.debit)-sum(l.credit) d from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id where e.organization_id=$1`, [G]);
ok(Math.abs(num(before.d) - 101.057) < 0.0001, `practice shop starts with the live gap (${before.d})`);
for (const n of [1, 2]) { try { await db.exec(fs.readFileSync(SQL + "2026-12-21-fix-old-entries.sql", "utf8")); ok(true, `fix file run ${n}`); } catch (e) { ok(false, `fix file run ${n}`, e.message); } }
const chk = await q(fs.readFileSync(SQL + "2026-12-21-fix-old-entries.sql", "utf8").split("commit;")[1]);
const g = chk.find((r) => r.shop === "Godwin Cycles Trading");
ok(num(g.difference) === 0 && num(g.unbalanced_entries) === 0, `books balance after the fix (difference ${g.difference})`, JSON.stringify(g));
ok(num(g.gst_problems) === 1, "only the odd-looking entry is left for a person to check", JSON.stringify(g));
const line = async (e, c) => await one(`select coalesce(sum(l.debit),0) d, coalesce(sum(l.credit),0) c, count(*) n from journal_entry_lines l join chart_of_accounts a on a.id=l.account_id where l.journal_entry_id=$1 and a.code=$2`, [e, c]);
const s4 = await line(e4, "4000"), g4 = await line(e4, "2100");
ok(Math.abs(num(s4.c) - num(s4.d) - (15999 + 101.05)) < 0.0001, "INV-00004: Sales = taxable 15,999 + extra 101.05");
ok(num(g4.c) === 799.95, "INV-00004: GST Payable 799.95");
ok(num((await line(e9, "2100")).c) === 466.6665 && num((await line(e10, "2100")).c) === 466.6665, "INV-00009 and -00010: GST moved");
ok(num((await line(eOk, "2100")).c) === 180, "a balanced old sale also gets its GST moved");
const p1 = await line(eP, "1300"), i1 = await line(eP, "1200");
ok(num(p1.d) === 1800 && num(i1.d) - num(i1.c) === 10000, "old purchase: GST Input 1,800, Inventory 10,000");
ok(num((await line(eOdd, "2100")).n) === 0, "the odd-looking entry was not changed");
ok(JSON.stringify(await q(`select account_id,debit,credit from journal_entry_lines where journal_entry_id=$1 order by account_id, debit`, [eW])) === snapW, "a correct entry in another shop is untouched");
const desc = (await one(`select description from journal_entries where id=$1`, [e4])).description;
ok(desc.includes("corrected 21 Dec 2026") && (desc.match(/corrected/g) || []).length === 2, "entry is marked, once per correction, even after running twice", desc);
const dates = await q(`select entry_date::text d from journal_entries where id in ($1,$2) order by 1`, [e4, eP]);
ok(dates[0].d === "2026-07-21" && dates[1].d === "2026-08-26", "original dates are kept");
const lines4 = num((await one(`select count(*) from journal_entry_lines where journal_entry_id=$1`, [e4])).count);
ok(lines4 === 7, "INV-00004 has its 4 original lines plus 3 added (no duplicates after 2 runs)", String(lines4));
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
