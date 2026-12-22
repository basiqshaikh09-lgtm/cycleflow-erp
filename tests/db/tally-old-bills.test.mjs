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
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql", "2026-12-22-close-direct-writes.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
for (const n of [1, 2]) { try { await db.exec(fs.readFileSync(SQL + "2026-12-22-tally-old-bills.sql", "utf8")); ok(true, `file run ${n}`); } catch (e) { ok(false, `file run ${n}`, e.message); } }
const O = "00000000-0000-0000-0000-0000000000a1", ORG = "10000000-0000-0000-0000-000000000001", P = "30000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users(id) values('${O}');
 insert into organizations(id,name,state,owner_id,timezone) values('${ORG}','A','Karnataka','${O}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner');
 insert into warehouses(organization_id,name,is_default) values('${ORG}','Main',true);
 insert into products(id,organization_id,name,sku,purchase_price,selling_price,gst_rate) values('${P}','${ORG}','ALLWYN DUNE','AD',9000,11500,18);`);
// old style bills exactly like the live ones (GST on top, price_mode empty)
async function oldBill(no, sub, disc, tax, total, lines) {
  const id = (await one(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,discount,tax,total,round_off,amount_paid,amount_due) values($1,$2,'invoice',$3,$4,$5,$6,0,$6,0) returning id`, [ORG, no, sub, disc, tax, total])).id;
  for (const [qty, price, ltax, rate] of lines) await q(`insert into sales_invoice_items(invoice_id,product_id,quantity,unit_price,total,tax_amount,tax_rate) values($1,$2,$3,$4,$5,$6,$7)`, [id, P, qty, price, qty * price, ltax, rate]);
  return id;
}
await asAdmin();
await oldBill("INV-202612-00018", 11500, 0, 2070, 13570, [[1, 11500, 2070, 18]]);
await oldBill("INV-OLD-DISC", 2000, 200, 324, 2124, [[1, 1000, 162, 18], [1, 1000, 162, 18]]);
await oldBill("INV-OLD-MIX", 1500, 0, 230, 1730, [[1, 1000, 180, 18], [1, 500, 50, 5]]);
// a new GST-inclusive bill through the real billing function
await asUser(O);
await q(`select adjust_stock($1,$2,(select id from warehouses where organization_id=$1),10,'adjustment',null,null,'x')`, [ORG, P]);
await q(`select complete_sale($1,null,$2::jsonb,100,'cash',13470,null)`, [ORG, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 13570 }])]);
const today = (await one(`select (now() at time zone 'Asia/Kolkata')::date::text d`)).d;
const r = (await one(`select get_tally_export($1,'2026-01-01',$2::date) r`, [ORG, today])).r;
for (const s of r.sales) {
  const sum = s.lines.reduce((t, l) => t + Number(l.taxable) + Number(l.tax), 0);
  const diff = Math.round((Number(s.total) - sum - Number(s.round_off)) * 100) / 100;
  ok(Math.abs(diff) <= 1, `${s.number}: lines add up to the bill total (${s.total})`, `lines ${sum}, difference ${diff}`);
}
const a = r.sales.find((s) => s.number === "INV-202612-00018");
ok(Number(a.lines[0].taxable) === 11500 && Number(a.lines[0].tax) === 2070, "INV-202612-00018: taxable 11,500 + GST 2,070", JSON.stringify(a.lines));
ok(r.sales.length === 4, "all 4 bills are in the export");
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
