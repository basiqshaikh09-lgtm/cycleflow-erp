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
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
for (const n of [1, 2]) { try { await db.exec(fs.readFileSync(SQL + "2026-12-21-report-totals.sql", "utf8")); ok(true, `report-totals file run ${n}`); } catch (e) { ok(false, `report-totals file run ${n}`, e.message); } }
const O="00000000-0000-0000-0000-0000000000a1", ST="00000000-0000-0000-0000-0000000000a2", AC="00000000-0000-0000-0000-0000000000a4", OT="00000000-0000-0000-0000-0000000000b1";
const ORG="10000000-0000-0000-0000-000000000001", ORG2="10000000-0000-0000-0000-000000000002", P="30000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users(id) values('${O}'),('${ST}'),('${AC}'),('${OT}');
 insert into organizations(id,name,state,owner_id,timezone) values('${ORG}','A','Karnataka','${O}','Asia/Kolkata'),('${ORG2}','B','Karnataka','${OT}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner'),('${ORG}','${ST}','staff'),('${ORG}','${AC}','accountant'),('${ORG2}','${OT}','owner');
 insert into warehouses(organization_id,name,is_default) values('${ORG}','Main',true);
 insert into products(id,organization_id,name,sku,purchase_price,selling_price,gst_rate) values('${P}','${ORG}','Tyre','T',100,236,18);`);
await asUser(O);
await q(`select complete_purchase($1,null,$2::jsonb,0,'cash',0)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1000, unit_cost: 100 }])]);
const t0 = Date.now();
for (let i = 0; i < 420; i++) {
  await q(`select complete_sale($1,null,$2::jsonb,0,'cash',$3,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }]), i % 3 === 0 ? 0 : 236]);
}
out.push(`  INFO 420 sales made in ${Math.round((Date.now() - t0) / 1000)}s`);
await asAdmin();
const lines = num((await one(`select count(*) from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id where e.organization_id=$1`, [ORG])).count);
out.push(`  INFO accounting lines in the test shop: ${lines}`);
ok(lines > 2000, "test shop has more than 2000 accounting lines");
// spread entries over 3 months so the cash book has an opening balance
await q(`update journal_entries set entry_date = date '2026-10-15' where organization_id=$1 and id in (select id from journal_entries where organization_id=$1 order by created_at limit 150)`, [ORG]);
await q(`update journal_entries set entry_date = date '2026-11-10' where organization_id=$1 and entry_date > '2026-11-30' and id in (select id from journal_entries where organization_id=$1 and entry_date > '2026-11-30' order by created_at limit 150)`, [ORG]);
const truth = await q(`select a.code, coalesce(sum(l.debit),0) d, coalesce(sum(l.credit),0) c from chart_of_accounts a left join journal_entry_lines l on l.account_id=a.id where a.organization_id=$1 group by a.code order by a.code`, [ORG]);
await asUser(AC);
const bal = (await one(`select get_account_balances($1) r`, [ORG])).r;
ok(truth.every((t) => { const b = bal.find((x) => x.code === t.code); return b && num(b.debit) === num(t.d) && num(b.credit) === num(t.c); }), "every account total matches the real total exactly (all " + truth.length + " accounts)");
const D = bal.reduce((s, a) => s + num(a.debit), 0), C = bal.reduce((s, a) => s + num(a.credit), 0);
ok(Math.abs(D - C) < 0.001, `trial balance balances: debits ${D} = credits ${C}`);
const nov = (await one(`select get_account_balances($1, date '2026-11-30') r`, [ORG])).r;
ok(nov.reduce((s, a) => s + num(a.debit), 0) < D, "balances up to a date leave out later entries");
await asAdmin();
const cashTruth = await one(`select coalesce(sum(case when e.entry_date < '2026-11-01' then l.debit-l.credit end),0) opening, coalesce(sum(case when e.entry_date between '2026-11-01' and '2026-12-31' then l.debit-l.credit end),0) moved, count(*) filter (where e.entry_date between '2026-11-01' and '2026-12-31') n from journal_entry_lines l join journal_entries e on e.id=l.journal_entry_id join chart_of_accounts a on a.id=l.account_id where a.organization_id=$1 and a.code='1000'`, [ORG]);
await asUser(O);
const cb = (await one(`select get_cash_book($1,'2026-11-01','2026-12-31') r`, [ORG])).r;
ok(num(cb.opening) === num(cashTruth.opening) && num(cashTruth.opening) > 0, `cash book opening balance is right (${cb.opening})`);
ok(cb.rows.length === num(cashTruth.n) && cb.rows.length > 0, `cash book lists every cash line in the period (${cb.rows.length})`);
ok(Math.abs(cb.rows.reduce((s, r) => s + num(r.debit) - num(r.credit), 0) - num(cashTruth.moved)) < 0.001, "cash book movement adds up");
let bad = false; try { await q(`select get_cash_book($1,'2026-01-01','2027-12-31')`, [ORG]); } catch { bad = true; } ok(bad, "a period longer than a year is refused");
await asAdmin();
await q(`update journal_entry_lines set reconciled = true where id in (select l.id from journal_entry_lines l join chart_of_accounts a on a.id=l.account_id where a.organization_id=$1 and a.code='1000' order by l.id limit 120)`, [ORG]);
const rt = await one(`select coalesce(sum(l.debit-l.credit) filter (where not reconciled),0) t, count(*) filter (where not reconciled) n from journal_entry_lines l join chart_of_accounts a on a.id=l.account_id where a.organization_id=$1 and a.code='1000'`, [ORG]);
await asUser(AC);
const br = (await one(`select get_bank_reconciliation($1) r`, [ORG])).r;
ok(num(br.unreconciled_total) === num(rt.t) && num(br.unreconciled_count) === num(rt.n), `reconciliation total counts every unticked line (${br.unreconciled_count} lines)`);
ok(br.rows.filter((r) => !r.reconciled).length === num(rt.n) && br.rows.filter((r) => r.reconciled).length === 120, "reconciliation shows all unticked lines and the ticked ones");
for (const [who, u, org] of [["staff", ST, ORG], ["another shop", OT, ORG]]) {
  await asUser(u);
  for (const fn of [`get_account_balances($1)`, `get_cash_book($1,'2026-12-01','2026-12-31')`, `get_bank_reconciliation($1)`]) {
    let e = ""; try { await q(`select ${fn}`, [org]); } catch (x) { e = x.message; }
    ok(e.includes("not_authorized"), `${who} cannot use ${fn.split("(")[0]}`);
  }
}
await asUser(O);
let e2 = ""; try { await q(`select _is_financial_member($1)`, [ORG]); } catch (x) { e2 = x.message; }
ok(e2.includes("permission denied"), "the helper cannot be called from the app");
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
