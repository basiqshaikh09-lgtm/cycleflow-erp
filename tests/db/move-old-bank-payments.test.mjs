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
const asUser = (u) => db.exec(`reset role; select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`);
const asAdmin = () => db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`);
const num = Number;
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql", "2026-12-22-close-direct-writes.sql", "2026-12-22-tally-old-bills.sql", "2026-12-22-expenses-one-step.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
const O = "00000000-0000-0000-0000-0000000000a1", ORG = "10000000-0000-0000-0000-000000000001", P = "20000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users(id) values('${O}');
 insert into organizations(id,name,state,owner_id,timezone) values('${ORG}','A','Karnataka','${O}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner');
 insert into products(id,organization_id,name,sku,purchase_price,selling_price,gst_rate) values('${P}','${ORG}','Tyre','T',100,236,18);`);
const bal = async (code) => num((await one(`select coalesce(sum(l.debit-l.credit),0) b from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id join chart_of_accounts a on a.id=l.account_id where e.organization_id=$1 and a.code=$2`, [ORG, code])).b);
const it = (n) => JSON.stringify([{ product_id: P, quantity: n, unit_price: 236 }]);
// OLD world (before today's files): everything goes to Cash
await asUser(O);
await q(`select complete_purchase($1,null,$2::jsonb,0,'cash',0)`, [ORG, JSON.stringify([{ product_id: P, quantity: 100, unit_cost: 100 }])]); // 10000 owed
await q(`select complete_sale($1,null,$2::jsonb,0,'cash',236,null)`, [ORG, it(1)]);      // cash +236
await q(`select complete_sale($1,null,$2::jsonb,0,'upi',236,null)`, [ORG, it(1)]);       // upi +236
const inv = (await one(`select complete_sale($1,null,$2::jsonb,0,'cash',0,null) id`, [ORG, it(2)])).id;
await q(`select record_sale_payment($1,100,'card')`, [inv]); await q(`select record_sale_payment($1,50,'cash')`, [inv]);
const pid = (await one(`select id from purchase_invoices where organization_id=$1 limit 1`, [ORG])).id;
await q(`select record_purchase_payment($1,3000,'bank_transfer')`, [pid]); await q(`select record_purchase_payment($1,500,'cash')`, [pid]);
await q(`select create_expense($1,'Rent',1000,'2026-12-20','upi')`, [ORG]); await q(`select create_expense($1,'Tea',30,'2026-12-20','cash')`, [ORG]);
await asAdmin();
// tick the old UPI sale's cash line as if reconciled
await q(`update journal_entry_lines set reconciled=true where id=(select l.id from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id join sales_invoices s on s.id=e.reference_id join chart_of_accounts a on a.id=l.account_id where s.payment_method='upi' and a.code='1000')`);
const cash0 = await bal("1000");
ok(cash0 === 236 + 236 + 100 + 50 - 3000 - 500 - 1000 - 30, "before: everything sits in Cash", String(cash0));
// today's files
await db.exec(fs.readFileSync(SQL + "2026-12-23-cash-and-bank.sql", "utf8"));
for (const n of [1, 2]) { try { const r = await db.exec(fs.readFileSync(SQL + "2026-12-23-move-old-bank-payments.sql", "utf8")); ok(true, `file run ${n}`); if (n === 2) { const c = r[r.length - 1].rows[0]; ok(num(c.difference) === 0, "final check: books still balance (difference 0)", JSON.stringify(c)); ok(num(c.cash_balance) === 236 + 50 - 500 - 30 && num(c.bank_balance) === 236 + 100 - 3000 - 1000, "final check shows the right Cash and Bank balances", JSON.stringify(c)); } } catch (e) { ok(false, `file run ${n}`, e.message); } }
ok(await bal("1000") === 236 + 50 - 500 - 30, "Cash now holds only cash money", String(await bal("1000")));
ok(await bal("1010") === 236 + 100 - 3000 - 1000, "Bank holds UPI sale, card payment, bank-transfer supplier payment, UPI expense", String(await bal("1010")));
ok(num((await one(`select count(*) from journal_entries where description like '%corrected 23 Dec 2026%'`)).count) === 4, "exactly 4 old entries corrected, running twice did not double them");
const tick = await one(`select bool_or(l.reconciled) t from journal_entry_lines l join chart_of_accounts a on a.id=l.account_id join journal_entries e on e.id=l.journal_entry_id join sales_invoices s on s.id=e.reference_id where a.code='1010' and s.payment_method='upi'`);
ok(tick.t === true, "a line already ticked in Bank Reconciliation stays ticked on Bank");
const unb = await q(`select e.id from journal_entries e join journal_entry_lines l on l.journal_entry_id=e.id group by e.id having abs(sum(l.debit)-sum(l.credit))>0.001`);
ok(unb.length === 0, "every single entry still balances");
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
