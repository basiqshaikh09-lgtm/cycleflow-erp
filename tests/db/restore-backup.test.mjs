import { setup } from "./_helpers.mjs";
import { busyShop, shopPicture } from "./_busy-shop.mjs";
const t = await setup(); const { q, one, ok, asUser, asAdmin, allowed, refused } = t;
const A = "00000000-0000-0000-0000-0000000000a1", B = "00000000-0000-0000-0000-0000000000b1", M = "00000000-0000-0000-0000-0000000000a2";
const last = (await t.run("2026-12-24-restore-backup.sql")).at(-1).rows[0]; await t.run("2026-12-25-history-and-month-lock.sql"); await t.run("2026-12-28-cash-count.sql"); await t.run("2026-12-31-edit-bill.sql"); ok(Number(last.restore_ready) === 4, "file runs twice; final check shows 4");
await t.db.exec(`insert into auth.users(id) values('${A}'),('${B}'),('${M}')`);
const OLD = await busyShop(t, A, "Old Shop"), before = await shopPicture(t, A, OLD);
const tables = (await (async () => { await asAdmin(); return one(`select _restore_tables() a`); })()).a;
const CHILD = { repair_parts: ["repair_id", "repair_tickets"], repair_status_logs: ["repair_id", "repair_tickets"], sales_invoice_items: ["invoice_id", "sales_invoices"], credit_note_items: ["credit_note_id", "credit_notes"], purchase_order_items: ["purchase_order_id", "purchase_orders"], purchase_invoice_items: ["purchase_invoice_id", "purchase_invoices"], debit_note_items: ["debit_note_id", "debit_notes"], journal_entry_lines: ["journal_entry_id", "journal_entries"] };
const file = {};
for (const n of [...tables, "invoice_counters", "barcode_counters"]) file[n] = (await q(CHILD[n] ? `select to_jsonb(x) d from ${n} x where ${CHILD[n][0]} in (select id from ${CHILD[n][1]} where organization_id=$1)` : `select to_jsonb(x) d from ${n} x where organization_id=$1`, [OLD])).map((r) => r.d);
file.organizations = (await q(`select to_jsonb(x) d from organizations x where id=$1`, [OLD])).map((r) => r.d);
ok(tables.every((n) => file[n].length > 0), "the test backup has rows in every table", tables.filter((n) => !file[n].length).join());
const load = async (org, f) => { const job = (await one(`select start_restore($1) j`, [org])).j; for (const [n, rows] of Object.entries(f)) if (rows.length) await q(`select upload_restore_rows($1,$2,$3::jsonb)`, [job, n, JSON.stringify(rows)]); return (await one(`select finish_restore($1) r`, [job])).r; };
const mk = async (u, n) => { await asUser(u); return (await one(`select create_organization_with_owner('${n}','O','n','9','','R','B','Goa','5','INR','Asia/Kolkata') id`)).id; };
// 1. into a new shop of ANOTHER owner, like a fresh Supabase, while the old shop still exists
const NEW = await mk(B, "New"); ok((await one(`select can_restore_backup($1) r`, [NEW])).r === true, "an empty shop can take a backup");
await q(`insert into warehouses(organization_id,name,is_default) values($1,'Main Warehouse',true)`, [NEW]);
const r = await load(NEW, file); ok(Number(r.books_difference) === 0 && Number(r.counts.sales_invoices) === file.sales_invoices.length && tables.every((n) => r.counts[n] === file[n].length), "every record was loaded; books balance", JSON.stringify(r));
const after = await shopPicture(t, B, NEW); ok(after === before, "GST, P&L, balances, cash book, Tally, stock, dues, bills, costs, repairs and pay are all exactly the same", (() => { let i = 0; while (i < before.length && before[i] === after[i]) i++; return before.slice(i - 80, i + 80) + " <> " + after.slice(i - 80, i + 80); })());
ok(await shopPicture(t, A, OLD) === before, "the old shop is untouched"); await asUser(B);
const n1 = (await one(`select state, gst_number, name from organizations where id=$1`, [NEW])); ok(n1.name === "Old Shop" && n1.state === "Karnataka" && n1.gst_number === "29ABCDE1234F1Z5", "shop details came back");
// numbering goes on
const P = (await one(`select id from products where organization_id=$1 and sku='007'`, [NEW])).id;
const s = (await one(`select complete_sale($1,null,$2::jsonb,0,'cash',236,null) id`, [NEW, JSON.stringify([{ product_id: P, quantity: 1, unit_price: 236 }])])).id; ok((await one(`select invoice_number n from sales_invoices where id=$1`, [s])).n.endsWith("-00004"), "the next bill is number 4, not 1");
ok((await one(`insert into products(organization_id,name,sku) values($1,'N','N') returning barcode b`, [NEW])).b.startsWith("200000000002"), "the next barcode continues too");
const C = (await one(`select id from customers where organization_id=$1`, [NEW])).id, due = (await one(`select id from sales_invoices where organization_id=$1 and type='opening'`, [NEW])).id; await allowed(`select record_sale_payment($1,300,'cash')`, [due], "a payment can be taken on a restored due");
// 2. refusals
ok((await one(`select can_restore_backup($1) r`, [NEW])).r === false, "a shop with records cannot be restored over"); await refused(`select start_restore($1)`, [NEW], "and the server refuses it", "restore_not_empty");
const E1 = await mk(B, "E1"); await asAdmin(); await q(`insert into org_members(organization_id,user_id,role) values($1,$2,'admin')`, [E1, M]); await asUser(M); await refused(`select start_restore($1)`, [E1], "an admin cannot restore, only the owner", "not_authorized");
await asUser(B); const job = (await one(`select start_restore($1) j`, [E1])).j; await asUser(A); await refused(`select upload_restore_rows($1,'products','[]')`, [job], "another person cannot add to my restore", "not_found"); await refused(`select finish_restore($1)`, [job], "or finish it", "not_found");
await asUser(B); await refused(`select upload_restore_rows($1,'org_members','[{}]')`, [job], "team members cannot be loaded from a file", "invalid_request"); await refused(`select finish_restore($1)`, [job], "a file without the Shop sheet is refused", "restore_bad_file"); await refused(`select * from restore_rows`, [], "nobody can read the waiting area", "permission denied");
// 3. a changed file cannot reach another shop
const evil = { organizations: file.organizations, products: [{ ...file.products[0], organization_id: OLD }], sales_invoices: [{ ...file.sales_invoices[0], customer_id: file.customers[0].id, organization_id: OLD, created_by: A }] };
const e = await load(E1, evil); const row = await one(`select organization_id o, customer_id c, created_by u from sales_invoices where organization_id=$1`, [E1]); ok(e.counts.products === 1 && row.o === E1 && row.c === null && row.u === null, "a file pointing at another shop's customer gets no link to it", JSON.stringify(row));
// 4. all or nothing
const E2 = await mk(B, "E2"); let msg = ""; try { await load(E2, { ...file, sales_invoice_items: [{ ...file.sales_invoice_items[0], quantity: "abc" }] }); } catch (x) { msg = x.message; }
ok(msg.includes("restore_failed: sheet sales_invoice_items") && (await q(`select 1 from products where organization_id=$1`, [E2])).length === 0, "one bad row: nothing at all is loaded, and it says which sheet", msg);
// 5. an old backup, before today's columns and tables
const strip = (rows, ...k) => rows.map((x) => { const y = { ...x }; k.forEach((c) => delete y[c]); return y; });
const oldFile = { ...file, repair_tickets: strip(file.repair_tickets, "price_mode", "discount"), sales_invoice_items: strip(file.sales_invoice_items, "unit_cost", "product_name", "product_sku", "hsn"), purchase_invoices: strip(file.purchase_invoices, "is_opening", "bill_from"), sales_invoices: strip(file.sales_invoices, "bill_to", "bill_from"), period_locks: [], invoice_counters: [], barcode_counters: [], employee_pay: [], opening_balances: [] }; delete oldFile.bill_versions;
const o = await load(E2, oldFile); await asAdmin(); const rt = await one(`select price_mode m, discount::int d from repair_tickets where organization_id=$1`, [E2]), cn = await one(`select next_value::int n from invoice_counters where organization_id=$1 and counter_type='sales_invoice'`, [E2]); const bd = await one(`select count(*)::int n from sales_invoices where organization_id=$1 and bill_from->>'name'='Old Shop'`, [E2]); ok(bd.n === file.sales_invoices.length, "bills from an older backup get their names filled in", JSON.stringify(bd)); ok(o.counts.products === 2 && rt.m === "exclusive" && rt.d === 0 && cn.n === 4, "an older backup loads too; numbering is worked out from the bills", JSON.stringify([rt, cn]));
await asAdmin(); ok(Number((await one(`select count(*) n from restore_jobs where organization_id in ($1,$2)`, [NEW, E2])).n) === 0, "finished restores leave nothing behind");
t.done();
