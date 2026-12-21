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
async function refused(sql, params, label, needle = "") {
  try { await q(sql, params); ok(false, label, "(was allowed)"); }
  catch (e) { ok(!needle || e.message.includes(needle) || e.message.includes("row-level security") || e.message.includes("permission denied"), label, e.message); }
}
async function allowed(sql, params, label) { try { await q(sql, params); ok(true, label); } catch (e) { ok(false, label, e.message); } }
await db.exec(fs.readFileSync(path.join(HERE, "live-schema-2026-12-21.sql"), "utf8"));
for (const f of ["2026-12-17-cost-of-goods.sql", "2026-12-17-state-names.sql", "2026-12-17-purchase-returns.sql", "2026-12-21-report-totals.sql"]) await db.exec(fs.readFileSync(SQL + f, "utf8"));
for (const n of [1, 2]) { try { await db.exec(fs.readFileSync(SQL + "2026-12-22-close-direct-writes.sql", "utf8")); ok(true, `file run ${n}`); } catch (e) { ok(false, `file run ${n}`, e.message); } }
const O="00000000-0000-0000-0000-0000000000a1", ST="00000000-0000-0000-0000-0000000000a2", OT="00000000-0000-0000-0000-0000000000b1";
const ORG="10000000-0000-0000-0000-000000000001", ORG2="10000000-0000-0000-0000-000000000002";
const P="30000000-0000-0000-0000-000000000001", C="40000000-0000-0000-0000-000000000001", S="50000000-0000-0000-0000-000000000001", WH="20000000-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users(id) values('${O}'),('${ST}'),('${OT}');
 insert into organizations(id,name,state,owner_id,timezone) values('${ORG}','A','Karnataka','${O}','Asia/Kolkata'),('${ORG2}','B','Karnataka','${OT}','Asia/Kolkata');
 insert into org_members(organization_id,user_id,role) values('${ORG}','${O}','owner'),('${ORG}','${ST}','staff'),('${ORG2}','${OT}','owner');
 insert into warehouses(id,organization_id,name,is_default) values('${WH}','${ORG}','Main',true);`);
await asUser(ST);
out.push("Normal app actions still work (as staff):");
await allowed(`insert into products(id,organization_id,name,sku,purchase_price,selling_price,gst_rate,stock) values($1,$2,'Tyre','T',100,236,18,0)`, [P, ORG], "add a product with stock 0");
await allowed(`update products set selling_price = 250, name = 'Tyre 26in' where id = $1`, [P], "edit a product's name and price");
await allowed(`insert into customers(id,organization_id,name,phone,state) values($1,$2,'Ravi','98','Karnataka')`, [C, ORG], "add a customer");
await allowed(`update customers set phone = '99' where id = $1`, [C], "edit a customer's phone");
await allowed(`insert into suppliers(id,organization_id,name,state) values($1,$2,'Hero','Karnataka')`, [S, ORG], "add a supplier");
await allowed(`select adjust_stock($1,$2,$3,10,'adjustment',null,null,'opening')`, [ORG, P, WH], "add opening stock through a stock movement");
ok(num((await one(`select stock from products where id=$1`, [P])).stock) === 10, "stock is now 10");
await allowed(`select complete_purchase($1,$2,$3::jsonb,0,'cash',0)`, [ORG, S, JSON.stringify([{ product_id: P, quantity: 5, unit_cost: 100 }])], "book a purchase bill (supplier balance goes up)");
ok(num((await one(`select outstanding_amount from suppliers where id=$1`, [S])).outstanding_amount) > 0, "supplier balance changed through the function");
const inv = (await one(`select complete_sale($1,$2,$3::jsonb,0,'cash',100,null) as id`, [ORG, C, JSON.stringify([{ product_id: P, quantity: 2, unit_price: 250 }])])).id;
ok(num((await one(`select pending_amount from customers where id=$1`, [C])).pending_amount) === 400, "a sale on credit updates the customer's dues (400)");
await allowed(`select record_sale_payment($1,100,'cash')`, [inv], "record a payment from the customer");
const bill = (await one(`select id from purchase_invoices where organization_id=$1 limit 1`, [ORG])).id;
await allowed(`select record_purchase_payment($1,100,'cash')`, [bill], "record a payment to the supplier");
await allowed(`select create_credit_note($1,$2,$3::jsonb,'r',null)`, [ORG, inv, JSON.stringify([{ product_id: P, quantity: 1 }])], "sales return");
await allowed(`select create_debit_note($1,$2,$3::jsonb,'r',null)`, [ORG, bill, JSON.stringify([{ product_id: P, quantity: 1 }])], "return to supplier");
const quo = (await one(`insert into sales_invoices(organization_id,invoice_number,type,subtotal,tax,total,amount_paid,amount_due) values($1,'QUO-1','quotation',250,38,250,0,0) returning id`, [ORG])).id;
await allowed(`insert into sales_invoice_items(invoice_id,product_id,quantity,unit_price,total,tax_rate) values($1,$2,1,250,250,18)`, [quo, P], "save a quotation and its items");
await allowed(`insert into sales_invoices(organization_id,invoice_number,type) values($1,'SO-1','sales_order')`, [ORG], "save a sales order");
const conv = (await one(`select complete_sale($1,$2,$3::jsonb,0,'cash',250,$4) as id`, [ORG, C, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 250 }]), quo])).id;
await allowed(`select mark_quotation_converted($1,$2)`, [quo, conv], "convert a quotation into an invoice");
await allowed(`select write_off_sale_balance($1)`, [inv], "write off a small balance");

out.push("Direct writes are now stopped (as staff):");
await refused(`insert into sales_invoices(organization_id,invoice_number,type,total,amount_paid) values($1,'FAKE-1','invoice',5000,5000)`, [ORG], "create a fake sales invoice directly");
await refused(`insert into sales_invoices(organization_id,invoice_number,type,amount_paid,amount_due) values($1,'QUO-X','quotation',0,500)`, [ORG], "create a quotation that pretends money is due");
await refused(`insert into sales_invoice_items(invoice_id,product_id,quantity,unit_price,total) values($1,$2,5,1,5)`, [inv, P], "add items to a real invoice directly");
await refused(`insert into purchase_invoices(organization_id,invoice_number,total) values($1,'FAKE-P',9999)`, [ORG], "create a fake purchase bill directly");
await refused(`insert into purchase_invoice_items(purchase_invoice_id,product_id,quantity,unit_cost,total) values($1,$2,1,1,1)`, [bill, P], "add items to a purchase bill directly");
await refused(`insert into credit_notes(organization_id,sales_invoice_id,credit_note_number,total) values($1,$2,'CN-FAKE',100)`, [ORG, inv], "create a fake sales return directly");
await refused(`insert into stock_ledger(organization_id,product_id,warehouse_id,type,quantity) values($1,$2,$3,'adjustment',50)`, [ORG, P, WH], "write stock history directly");
await refused(`insert into warehouse_stock(organization_id,warehouse_id,product_id,quantity) values($1,$2,$3,50)`, [ORG, WH, P], "add warehouse stock directly");
const wsBefore = await one(`select quantity from warehouse_stock where product_id=$1`, [P]);
await q(`update warehouse_stock set quantity = 999 where product_id=$1`, [P]).catch(() => {});
ok(num((await one(`select quantity from warehouse_stock where product_id=$1`, [P])).quantity) === num(wsBefore.quantity), "editing warehouse stock directly changes nothing");
await refused(`update products set stock = 999 where id=$1`, [P], "change a product's stock directly", "not_authorized");
await refused(`insert into products(organization_id,name,sku,purchase_price,selling_price,stock) values($1,'X','X1',1,1,50)`, [ORG], "add a product with stock typed in", "not_authorized");
await refused(`update customers set pending_amount = 12345 where id=$1`, [C], "change a customer's dues directly", "not_authorized");
await refused(`insert into customers(organization_id,name,pending_amount) values($1,'Y',500)`, [ORG], "add a customer with dues typed in", "not_authorized");
await refused(`update suppliers set outstanding_amount = 0 where id=$1`, [S], "clear a supplier's balance directly", "not_authorized");
await refused(`select _balance_guard()`, [], "the guard itself cannot be called");
await asUser(OT);
await refused(`insert into sales_invoices(organization_id,invoice_number,type) values($1,'QUO-Z','quotation')`, [ORG], "another shop cannot save a quotation in our shop");
await asAdmin();
const unb = await q(`select e.id from journal_entries e join journal_entry_lines l on l.journal_entry_id=e.id group by e.id having abs(sum(l.debit)-sum(l.credit))>0.001`);
ok(unb.length === 0, "all accounting entries still balance");
const chk = await q(fs.readFileSync(SQL + "2026-12-22-close-direct-writes.sql", "utf8").split("commit;")[1]);
ok(chk.length === 2 && chk.every((r) => r.tablename.startsWith("sales_invoice")), "only the two quotation rules can still write", JSON.stringify(chk));
console.log(out.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
