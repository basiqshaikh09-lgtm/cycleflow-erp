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
async function refused(sql, params, label, needle) { try { await q(sql, params); ok(false, label, "(allowed)"); } catch (e) { ok(!needle || e.message.includes(needle) || e.message.includes("permission denied") || e.message.includes("row-level security"), label, e.message); } }
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql", "2026-12-22-close-direct-writes.sql", "2026-12-22-tally-old-bills.sql", "2026-12-22-expenses-one-step.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
const O = "00000000-0000-0000-0000-0000000000a1", ST = "00000000-0000-0000-0000-0000000000a2", OT = "00000000-0000-0000-0000-0000000000b1";
const ORG = "10000000-0000-0000-0000-000000000001", ORG2 = "10000000-0000-0000-0000-000000000002";
const P = "20000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users(id) values('${O}'),('${ST}'),('${OT}');
 insert into organizations(id,name,state,owner_id,timezone) values('${ORG}','A','Karnataka','${O}','Asia/Kolkata'),('${ORG2}','B','Karnataka','${OT}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner'),('${ORG}','${ST}','staff'),('${ORG2}','${OT}','owner');
 insert into products(id,organization_id,name,sku,purchase_price,selling_price,gst_rate) values('${P}','${ORG}','Tyre','T',100,236,18);`);
const bal = async (code) => num((await one(`select coalesce(sum(l.debit-l.credit),0) b from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id join chart_of_accounts a on a.id=l.account_id where e.organization_id=$1 and a.code=$2`, [ORG, code])).b);
// an OLD entry before the file: a UPI sale that went to Cash (as today)
await asUser(O);
await q(`select complete_purchase($1,null,$2::jsonb,0,'cash',0)`, [ORG, JSON.stringify([{ product_id: P, quantity: 100, unit_cost: 100 }])]);
await q(`select complete_sale($1,null,$2::jsonb,0,'upi',236,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }])]);
const cashBefore = await bal("1000");
await asAdmin();
for (const n of [1, 2]) { try { const r = await db.exec(fs.readFileSync(SQL + "2026-12-23-cash-and-bank.sql", "utf8")); ok(true, `file run ${n}`); if (n === 2) { const last = r[r.length - 1].rows; ok(last.length === 1 && num(last[0].bank_account) === 1, "final check: shop A has exactly one Bank account", JSON.stringify(last)); } } catch (e) { ok(false, `file run ${n}`, e.message); } }
ok(await bal("1000") === cashBefore, "old entries are not moved (Cash unchanged by running the file)");
await asUser(O);
// sales
await q(`select complete_sale($1,null,$2::jsonb,0,'cash',236,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }])]);
ok(await bal("1000") === cashBefore + 236 && await bal("1010") === 0, "cash sale goes to Cash");
await q(`select complete_sale($1,null,$2::jsonb,0,'credit',100,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }])]);
ok(await bal("1000") === cashBefore + 336 && await bal("1010") === 0, "a pay-later bill's part paid at the counter goes to Cash");
for (const m of ["upi", "card", "bank_transfer", "UPI "]) await q(`select complete_sale($1,null,$2::jsonb,0,$3,236,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }]), m]);
ok(await bal("1010") === 944, "UPI / card / bank transfer sales go to Bank", String(await bal("1010")));
// credit sale, part payments later
const inv = (await one(`select complete_sale($1,null,$2::jsonb,0,'cash',0,null) id`, [ORG, JSON.stringify([{ product_id: P, quantity: 2, unit_price: 236 }])])).id;
await q(`select record_sale_payment($1,100,'upi')`, [inv]); await q(`select record_sale_payment($1,50,'cash')`, [inv]);
ok(await bal("1010") === 1044 && await bal("1000") === cashBefore + 386, "later customer payments: UPI to Bank, cash to Cash");
// purchases
const c0 = await bal("1000"), b0 = await bal("1010");
await q(`select complete_purchase($1,null,$2::jsonb,0,'bank_transfer',500)`, [ORG, JSON.stringify([{ product_id: P, quantity: 10, unit_cost: 100 }])]);
ok(await bal("1010") === b0 - 500 && await bal("1000") === c0, "purchase paid by bank transfer comes out of Bank", String(await bal("1010")));
const pid = (await one(`select id from purchase_invoices where organization_id=$1 and amount_due>0 order by created_at desc limit 1`, [ORG])).id;
await q(`select record_purchase_payment($1,200,'cash')`, [pid]); await q(`select record_purchase_payment($1,100,'upi')`, [pid]);
ok(await bal("1000") === c0 - 200 && await bal("1010") === b0 - 600, "supplier payments: cash from Cash, UPI from Bank");
// expenses
await q(`select create_expense($1,'Rent',1000,'2026-12-20','bank_transfer')`, [ORG]); await q(`select create_expense($1,'Tea',30,'2026-12-20','cash')`, [ORG]);
ok(await bal("1010") === b0 - 1600 && await bal("1000") === c0 - 230, "expenses: bank transfer from Bank, cash from Cash");
// reports
const br = (await one(`select get_bank_reconciliation($1) r`, [ORG])).r;
ok(JSON.stringify(br).includes("1010") || (br.rows ?? br.lines ?? []).length > 0, "Bank Reconciliation now lists Bank entries", JSON.stringify(br).slice(0, 300));
const ab = (await one(`select get_account_balances($1) r`, [ORG])).r;
ok(JSON.stringify(ab).includes("Bank"), "Trial Balance / Balance Sheet show a Bank line", JSON.stringify(ab).slice(0, 200));
const tb = await one(`select sum(l.debit) d, sum(l.credit) c from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id where e.organization_id=$1`, [ORG]);
ok(Math.abs(num(tb.d) - num(tb.c)) < 0.001, "Trial Balance still equal");
// safety
await asUser(OT);
await refused(`select record_sale_payment($1,1,'upi')`, [inv], "another shop cannot record payments on our bill", "not_authorized");
await refused(`select get_bank_reconciliation($1)`, [ORG], "another shop cannot see our bank reconciliation", "not_authorized");
await asUser(ST);
await refused(`select _ensure_account($1,'1010')`, [ORG], "staff cannot call the internal account helper directly");
await asAdmin();
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
